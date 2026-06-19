let currentChatId = null;
let currentChat = null;
let examStructureVisible = false;

window.onload = function () {
    loadChatHistory();
    loadSavedData();
};

function loadSavedData() {
    const savedName = localStorage.getItem('studentName');
    const savedCode = localStorage.getItem('classCode');

    if (savedName) document.getElementById('studentName').value = savedName;
    if (savedCode) document.getElementById('classCode').value = savedCode;
}

function toggleExamStructure() {
    const structure = document.getElementById('examStructure');
    examStructureVisible = !examStructureVisible;

    if (examStructureVisible) {
        structure.style.display = 'block';
        structure.style.animation = 'slideDown 0.4s ease';
    } else {
        structure.style.animation = 'slideUp 0.4s ease';
        setTimeout(() => { structure.style.display = 'none'; }, 350);
    }
}

function switchTab(part, event) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    document.querySelectorAll('.structure-content').forEach(c => c.classList.remove('active'));
    document.getElementById(part).classList.add('active');
}

function selectTask(taskNumber) {
    const map = {
        'practical_plan': 'practical_plan', 'practical_flat': 'practical_flat',
        'practical_tariff': 'practical_tariff', 'practical_oven': 'practical_oven',
        'practical_tyres': 'practical_tyres', 'practical_greenhouse': 'practical_greenhouse',
        'practical_paper': 'practical_paper', 'practical_roads': 'practical_roads',
        'practical_umbrella': 'practical_umbrella',
        6: 'task6', 7: 'task7', 8: 'task8', 9: 'task9', 10: 'task10',
        11: 'task11', 12: 'task12', 13: 'task13', 14: 'task14',
        15: 'task15', 16: 'task16', 17: 'task17', 18: 'task18',
        19: 'task19', 20: 'task20', 21: 'task21', 22: 'task22',
        23: 'task23', 24: 'task24', 25: 'task25'
    };
    document.getElementById('ogeTopic').value = map[taskNumber] || 'general';
    document.querySelector('.new-chat-screen').scrollIntoView({ behavior: 'smooth' });
}

function selectTopic(topic) {
    document.getElementById('ogeTopic').value = topic;
    document.querySelector('.new-chat-screen').scrollIntoView({ behavior: 'smooth' });
}

async function createNewChat() {
    const name = document.getElementById('studentName').value.trim();
    const topic = document.getElementById('ogeTopic').value;
    const classCode = document.getElementById('classCode').value.trim();

    if (!name) {
        showNotification('Введи своё имя', 'warning');
        return;
    }

    if (!classCode) {
        showNotification('Введи код класса (дал учитель)', 'warning');
        return;
    }

    // Сохраняем в localStorage
    localStorage.setItem('studentName', name);
    localStorage.setItem('classCode', classCode);

    try {
        const res = await fetch('/api/chat/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentName: name, topic, classCode })
        });
        const data = await res.json();

        if (data.error) {
            showNotification(data.error, 'error');
            return;
        }

        currentChatId = data.chatId;
        currentChat = data.chat;
        openChat();
    } catch (e) {
        console.error(e);
        showNotification('Ошибка создания чата', 'error');
    }
}

async function loadChatHistory() {
    try {
        const res = await fetch('/api/chats');
        const chats = await res.json();
        const container = document.getElementById('chatHistory');

        if (!chats.length) {
            container.innerHTML = `<div style="text-align:center;color:#7f8c8d;padding:20px;"><p>📚 Пока нет консультаций</p></div>`;
            return;
        }

        container.innerHTML = chats.map(c => `
            <div class="chat-history-item" onclick="openExistingChat('${c.id}')">
                <div class="student-name">👤 ${c.studentName}</div>
                <div class="chat-meta">
                    <span class="oge-topic-badge">${c.topicName}</span>
                    <span>${formatDate(c.lastActivity)}</span>
                    <span>💬 ${c.messageCount}</span>
                </div>
                <button class="delete-chat-btn" onclick="deleteChat(event, '${c.id}')" title="Удалить чат">✕</button>
            </div>
        `).join('');
    } catch (e) { }
}

async function openExistingChat(chatId) {
    try {
        const res = await fetch(`/api/chat/${chatId}`);
        currentChat = await res.json();
        currentChatId = chatId;
        openChat();
    } catch (e) { }
}

function openChat() {
    document.getElementById('newChatScreen').style.display = 'none';
    document.getElementById('chatScreen').style.display = 'flex';
    document.getElementById('chatStudentName').textContent = `👤 ${currentChat.studentName}`;
    document.getElementById('chatTopic').textContent = currentChat.topicName;
    updateAttemptsCounter();
    displayMessages();
}

function displayMessages() {
    const container = document.getElementById('chatMessages');
    container.innerHTML = '';
    currentChat.messages.forEach(m => addMessageToChat(m.content, m.role, m.timestamp));
    container.scrollTop = container.scrollHeight;
}

function addMessageToChat(text, sender, timestamp) {
    const container = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = `message ${sender === 'user' ? 'user-message' : 'bot-message'}`;

    const time = timestamp ? new Date(timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';

    let formattedText = text
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/\n/g, '<br>');

    div.innerHTML = `${formattedText}${time ? `<div class="timestamp">${time}</div>` : ''}`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    renderMath();
}

async function sendMessage() {
    const input = document.getElementById('userInput');
    const message = input.value.trim();
    if (!message || !currentChatId) return;

    addMessageToChat(message, 'user', new Date().toISOString());
    input.value = '';
    showTyping(true);

    try {
        const res = await fetch(`/api/chat/${currentChatId}/message`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });
        const data = await res.json();

        if (data.response) {
            addMessageToChat(data.response, 'assistant', new Date().toISOString());
            if (currentChat) currentChat.attemptsCount = data.attemptsCount || currentChat.attemptsCount;
            updateAttemptsCounter();
            if (data.notificationSent) showNotification('🔔 Уведомление учителю', 'info');
        }
    } catch (e) {
        addMessageToChat('Ошибка. Попробуй ещё раз.', 'assistant');
    } finally {
        showTyping(false);
    }
}

function updateAttemptsCounter() {
    const c = document.getElementById('attemptsCounter');
    if (currentChat) {
        const a = currentChat.attemptsCount || 0;
        c.textContent = `Попыток: ${a}/3`;
        c.className = a >= 3 ? 'attempts-counter warning' : 'attempts-counter';
    }
}

function backToChats() {
    document.getElementById('chatScreen').style.display = 'none';
    document.getElementById('newChatScreen').style.display = 'block';
    currentChatId = null;
    currentChat = null;
    loadChatHistory();
}

function handleKeyPress(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

function showTyping(show) {
    document.getElementById('typingIndicator').style.display = show ? 'flex' : 'none';
}

function formatDate(d) {
    const diff = new Date() - new Date(d);
    if (diff < 3600000) return `${Math.floor(diff / 60000)} мин. назад`;
    if (diff < 86400000) return new Date(d).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return new Date(d).toLocaleDateString('ru-RU');
}

function showNotification(msg, type) {
    const n = document.createElement('div');
    n.className = 'notification-toast';
    n.style.borderLeftColor = type === 'warning' ? '#f39c12' : type === 'error' ? '#e74c3c' : '#2ecc71';
    n.textContent = msg;
    document.body.appendChild(n);
    setTimeout(() => { n.style.animation = 'slideInRight 0.5s reverse'; setTimeout(() => n.remove(), 500); }, 3000);
}

function renderMath() {
    if (typeof renderMathInElement !== 'undefined') {
        renderMathInElement(document.getElementById('chatMessages'), {
            delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '$', right: '$', display: false },
                { left: '\\(', right: '\\)', display: false },
                { left: '\\[', right: '\\]', display: true }
            ],
            throwOnError: false
        });
    }
}

function resetSavedData() {
    localStorage.removeItem('studentName');
    localStorage.removeItem('classCode');
    document.getElementById('studentName').value = '';
    document.getElementById('classCode').value = '';
    showNotification('Данные сброшены', 'info');
}

async function deleteChat(event, chatId) {
    event.stopPropagation();

    if (!confirm('Удалить эту консультацию?')) return;

    try {
        const res = await fetch(`/api/chat/${chatId}`, {
            method: 'DELETE'
        });

        if (res.ok) {
            if (currentChatId === chatId) {
                backToChats();
            }
            loadChatHistory();
            showNotification('Чат удалён', 'info');
        }
    } catch (e) {
        console.error('Ошибка удаления:', e);
    }
}