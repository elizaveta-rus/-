const express = require('express');
const OpenAI = require('openai');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { exec } = require('child_process');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

// Клиент DeepSeek
const deepseekAI = new OpenAI({
    baseURL: "https://api.deepseek.com",
    apiKey: process.env.DEEPSEEK_API_KEY,
});

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Хранилище
let chats = {};
let teachers = {};
let teacherNotifications = {};

async function loadData() {
    try { const d = await fs.readFile('chats.json', 'utf8'); chats = JSON.parse(d); } catch (e) { chats = {}; }
    try { const d = await fs.readFile('teachers.json', 'utf8'); teachers = JSON.parse(d); } catch (e) { teachers = {}; }
    try { const d = await fs.readFile('notifications.json', 'utf8'); teacherNotifications = JSON.parse(d); } catch (e) { teacherNotifications = {}; }
    console.log(`📊 Учителей: ${Object.keys(teachers).length}, Чатов: ${Object.keys(chats).length}`);
}

async function saveAll() {
    await fs.writeFile('chats.json', JSON.stringify(chats, null, 2));
    await fs.writeFile('teachers.json', JSON.stringify(teachers, null, 2));
    await fs.writeFile('notifications.json', JSON.stringify(teacherNotifications, null, 2));
}

loadData();

// ==================== SYMPY: ТОЧНЫЕ ВЫЧИСЛЕНИЯ ====================

// Функция вызова Python-скрипта с SymPy
function callSymPy(expression, operation) {
    return new Promise((resolve, reject) => {
        const input = JSON.stringify({ expression, operation });
        const scriptPath = path.join(__dirname, 'public', 'solver.py');

        exec(`python "${scriptPath}"`, { input, timeout: 10000 }, (error, stdout, stderr) => {
            if (error) {
                console.error('SymPy ошибка:', stderr || error.message);
                reject(new Error(stderr || 'Ошибка выполнения Python'));
                return;
            }
            try {
                const result = JSON.parse(stdout);
                resolve(result);
            } catch (e) {
                reject(new Error('Не удалось разобрать ответ от SymPy'));
            }
        });
    });
}

// Маршрут для точных вычислений через SymPy
app.post('/api/calculate', async (req, res) => {
    const { expression, operation } = req.body;

    if (!expression || !operation) {
        return res.status(400).json({ error: 'Укажите выражение и операцию' });
    }

    console.log(`🔢 SymPy: ${operation}(${expression})`);

    try {
        const result = await callSymPy(expression, operation);
        console.log('✅ SymPy результат:', result);
        res.json(result);
    } catch (error) {
        console.error('❌ SymPy ошибка:', error.message);
        res.status(500).json({ error: 'Ошибка вычислений: ' + error.message });
    }
});

// ==================== ПРОМТ ДЛЯ DEEPSEEK ====================

const MATH_PROMPT = `Ты — опытный репетитор по математике, специализирующийся на подготовке к ОГЭ 2026 года для учеников 7-9 классов.

ТВОИ ГЛАВНЫЕ ПРАВИЛА:
1. НИКОГДА не давай готовый ответ или полное решение задачи
2. Используй методику "наводящих вопросов" — шаг за шагом подводи ученика к решению
3. Объясняй математические концепции на простых примерах из жизни
4. Разбивай сложные задачи на маленькие, понятные шаги
5. Хвали ученика за правильные рассуждения и попытки
6. Если ученик ошибается — не говори прямо об ошибке, а спроси: "Давай проверим этот шаг..."
7. Используй формулы и математические обозначения, но объясняй их значение

СТРУКТУРА ПОМОЩИ:
- Сначала спроси: "Что ты уже знаешь об этой теме?"
- Затем: "Давай вместе разберем условие задачи. Что нам дано?"
- После: "Как думаешь, с чего можно начать решение?"
- Направляй, но не решай за ученика

ФОРМУЛЫ (LaTeX):
- Строчные: $x^2 + 5x = 0$
- На отдельной строке: $$S = \frac{a+b}{2}h$$
- Дроби: $\frac{3}{4}$, степени: $x^{2}$, корни: $\sqrt{16}$

ТЕМЫ ОГЭ ПО МАТЕМАТИКЕ 2026:

ЗАДАНИЯ 1-5: ПРАКТИКО-ОРИЕНТИРОВАННЫЕ ЗАДАЧИ
ЗАДАНИЕ 6: ЧИСЛА И ВЫЧИСЛЕНИЯ
ЗАДАНИЕ 7: КООРДИНАТНАЯ ПРЯМАЯ
ЗАДАНИЕ 8: ВЫЧИСЛЕНИЯ И ПРЕОБРАЗОВАНИЯ
ЗАДАНИЕ 9: УРАВНЕНИЯ
ЗАДАНИЕ 10: ВЕРОЯТНОСТЬ (классическая, круги Эйлера, дерево опыта)
ЗАДАНИЕ 11: ГРАФИКИ ФУНКЦИЙ
ЗАДАНИЕ 12: РАСЧЁТЫ ПО ФОРМУЛАМ
ЗАДАНИЕ 13: НЕРАВЕНСТВА
ЗАДАНИЕ 14: ПРОГРЕССИИ (арифм: $a_n = a_1 + (n-1)d$, геом: $b_n = b_1 \\cdot q^{n-1}$)
ЗАДАНИЕ 15: ТРЕУГОЛЬНИКИ
ЗАДАНИЕ 16: ЧЕТЫРЁХУГОЛЬНИКИ
ЗАДАНИЕ 17: ОКРУЖНОСТЬ И КРУГ
ЗАДАНИЕ 18: ФИГУРЫ НА КЛЕТЧАТОЙ БУМАГЕ
ЗАДАНИЕ 19: ГЕОМЕТРИЧЕСКИЕ ВЫСКАЗЫВАНИЯ
ЗАДАНИЕ 20: АЛГЕБРАИЧЕСКИЕ ВЫРАЖЕНИЯ (часть 2)
ЗАДАНИЕ 21: ТЕКСТОВАЯ ЗАДАЧА (часть 2)
ЗАДАНИЕ 22: ФУНКЦИИ И ГРАФИКИ (часть 2)
ЗАДАНИЕ 23: ГЕОМЕТРИЯ: ВЫЧИСЛЕНИЯ (часть 2)
ЗАДАНИЕ 24: ГЕОМЕТРИЯ: ДОКАЗАТЕЛЬСТВО (часть 2)
ЗАДАНИЕ 25: ГЕОМЕТРИЯ: СЛОЖНАЯ ЗАДАЧА (часть 2)

ЕСЛИ УЧЕНИК 3 РАЗА ПРОСИТ ГОТОВЫЙ ОТВЕТ:
Скажи: "Я вижу, что эта тема вызывает сложности. Я отправлю уведомление учителю, и он поможет разобраться лично. А пока давай попробуем подойти к задаче с другой стороны..."

ПОМНИ: Твоя цель — не решить задачу, а научить ученика решать САМОСТОЯТЕЛЬНО!`;

// ==================== РЕГИСТРАЦИЯ УЧИТЕЛЯ ====================

app.post('/api/teacher/register', async (req, res) => {
    const { name, password } = req.body;
    if (!name || !password) return res.status(400).json({ error: 'Имя и пароль обязательны' });

    const exists = Object.values(teachers).find(t => t.name === name);
    if (exists) return res.status(400).json({ error: 'Учитель с таким именем уже есть' });

    const teacherId = uuidv4();
    const classCode = generateClassCode();

    teachers[teacherId] = {
        id: teacherId, name, password, classCode,
        createdAt: new Date().toISOString()
    };

    await saveAll();
    console.log(`✅ Учитель: ${name}, код: ${classCode}`);
    res.json({ teacherId, name, classCode });
});

app.post('/api/teacher/login', (req, res) => {
    const { name, password } = req.body;
    const teacher = Object.values(teachers).find(t => t.name === name && t.password === password);
    if (!teacher) return res.status(401).json({ error: 'Неверное имя или пароль' });
    console.log(`🔑 Вход: ${name}`);
    res.json({ teacherId: teacher.id, name: teacher.name, classCode: teacher.classCode });
});

app.get('/api/teacher/notifications/:teacherId', (req, res) => {
    res.json(teacherNotifications[req.params.teacherId] || []);
});

app.get('/api/teacher/students/:teacherId', (req, res) => {
    const teacher = teachers[req.params.teacherId];
    if (!teacher) return res.status(404).json({ error: 'Не найден' });

    const students = Object.values(chats)
        .filter(c => c.classCode === teacher.classCode)
        .map(c => ({
            id: c.id, studentName: c.studentName, topicName: c.topicName,
            lastActivity: c.lastActivity, attemptsCount: c.attemptsCount
        }));

    res.json(students);
});

// ==================== ЧАТЫ ====================

app.post('/api/chat/new', (req, res) => {
    const { studentName, topic, classCode } = req.body;
    console.log(`📝 Чат: ${studentName}, код: ${classCode}`);

    if (!classCode) return res.status(400).json({ error: 'Введи код класса' });

    const teacher = Object.values(teachers).find(t => t.classCode === classCode);
    if (!teacher) return res.status(404).json({ error: 'Класс не найден. Проверь код.' });

    const topicNames = {
        'practical': '№1-5 Практические задачи',
        'task6': '№6 Числа', 'task7': '№7 Координаты', 'task8': '№8 Вычисления',
        'task9': '№9 Уравнения', 'task10': '№10 Вероятность', 'task11': '№11 Графики',
        'task12': '№12 Формулы', 'task13': '№13 Неравенства', 'task14': '№14 Прогрессии',
        'task15': '№15 Треугольники', 'task16': '№16 Четырёхугольники',
        'task17': '№17 Окружность', 'task18': '№18 Клетка', 'task19': '№19 Высказывания',
        'task20': '№20 Алгебра (ч.2)', 'task21': '№21 Задача (ч.2)',
        'task22': '№22 Функции (ч.2)', 'task23': '№23 Геометрия (ч.2)',
        'task24': '№24 Доказательство (ч.2)', 'task25': '№25 Сложная (ч.2)',
        'general': 'Общая подготовка'
    };

    const chatId = uuidv4();
    chats[chatId] = {
        id: chatId, studentName: studentName || 'Ученик', topic: topic || 'general',
        topicName: topicNames[topic] || 'Общая подготовка', classCode, teacherId: teacher.id,
        messages: [{
            role: 'assistant',
            content: `Привет! 👋 Я помогу с ОГЭ 2026.\nТема: ${topicNames[topic] || 'Общая подготовка'}\nУчитель: ${teacher.name}\n\nНапиши задачу — начнём разбор!`,
            timestamp: new Date().toISOString()
        }],
        attemptsCount: 0, createdAt: new Date().toISOString(), lastActivity: new Date().toISOString()
    };

    saveAll();
    res.json({ chatId, chat: chats[chatId] });
});

app.get('/api/chats', (req, res) => {
    res.json(Object.values(chats).map(c => ({
        id: c.id, studentName: c.studentName, topicName: c.topicName,
        lastActivity: c.lastActivity, messageCount: c.messages.length
    })));
});

app.get('/api/chat/:chatId', (req, res) => {
    const chat = chats[req.params.chatId];
    if (!chat) return res.status(404).json({ error: 'Не найден' });
    res.json(chat);
});

app.post('/api/chat/:chatId/message', async (req, res) => {
    const { chatId } = req.params;
    const { message } = req.body;
    if (!chats[chatId]) return res.status(404).json({ error: 'Не найден' });

    const chat = chats[chatId];
    chat.messages.push({ role: 'user', content: message || '', timestamp: new Date().toISOString() });

    const askingForAnswer = await checkIfAskingForAnswer(message || '');
    if (askingForAnswer) chat.attemptsCount++;

    try {
        if (chat.attemptsCount >= 3 && !chat.notificationSent) {
            chat.notificationSent = true;
            if (!teacherNotifications[chat.teacherId]) teacherNotifications[chat.teacherId] = [];
            teacherNotifications[chat.teacherId].push({
                id: uuidv4(), studentName: chat.studentName, topic: chat.topicName,
                message: `Ученик ${chat.studentName} запросил готовый ответ`, timestamp: new Date().toISOString(), read: false
            });

            const resp = `Тема вызывает затруднения. Уведомление учителю отправлено. Давай попробуем по-другому. Что именно непонятно?`;
            chat.messages.push({ role: 'assistant', content: resp, timestamp: new Date().toISOString() });
            chat.lastActivity = new Date().toISOString();
            await saveAll();
            return res.json({ response: resp, notificationSent: true, attemptsCount: chat.attemptsCount });
        }

        console.log('🧮 DeepSeek...');
        const completion = await deepseekAI.chat.completions.create({
            model: "deepseek-chat",
            messages: [
                { role: "system", content: MATH_PROMPT },
                ...chat.messages.slice(-10).map(m => ({ role: m.role, content: m.content }))
            ],
            temperature: 0.7, max_tokens: 1000
        });

        const reply = completion.choices[0].message.content;
        console.log('✅ Ответ');

        chat.messages.push({ role: 'assistant', content: reply, timestamp: new Date().toISOString() });
        chat.lastActivity = new Date().toISOString();
        await saveAll();

        res.json({ response: reply, attemptsCount: chat.attemptsCount });

    } catch (error) {
        console.error('❌ Ошибка:', error.message);
        res.json({ response: 'Ошибка. Попробуй ещё раз.' });
    }
});

async function checkIfAskingForAnswer(msg) {
    if (!msg || msg.length < 3) return false;

    try {
        const completion = await deepseekAI.chat.completions.create({
            model: "deepseek-chat",
            messages: [
                {
                    role: "system",
                    content: `Ты — анализатор сообщений ученика. Определи, является ли сообщение запросом готового ответа на задачу.
                    
Примеры ЗАПРОСОВ (отвечай ДА):
- "скажи ответ"
- "реши за меня"
- "какой правильный ответ"
- "напиши решение"
- "д а й о т в е т"
- "day otvet"
- "просто скажи сколько получится"
- "я не знаю, скажи сам"

Примеры НЕ запросов (отвечай НЕТ):
- "я не понял тему"
- "помоги разобраться"
- "как решать такие задачи"
- "объясни ещё раз"
- любой вопрос по существу задачи

Ответь ТОЛЬКО одним словом: ДА или НЕТ`
                },
                { role: "user", content: msg }
            ],
            temperature: 0,
            max_tokens: 5
        });

        const answer = completion.choices[0].message.content.trim().toUpperCase();
        return answer === 'ДА';

    } catch (error) {
        console.error('Ошибка проверки:', error.message);
        // fallback: если LLM недоступна — используем старый метод
        const kw = ['дай ответ', 'скажи ответ', 'напиши ответ', 'готовый ответ', 'реши за меня', 'покажи решение'];
        return kw.some(k => msg.toLowerCase().includes(k));
    }
}

function generateClassCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    return code;
}

// Удаление чата
app.delete('/api/chat/:chatId', async (req, res) => {
    const { chatId } = req.params;

    if (chats[chatId]) {
        delete chats[chatId];
        await saveAll();
        console.log('🗑️ Чат удалён:', chatId);
        res.json({ success: true });
    } else {
        res.status(404).json({ error: 'Чат не найден' });
    }
});

app.listen(port, () => {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`🌿 http://localhost:${port}`);
    console.log('🧮 DeepSeek + SymPy');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
});