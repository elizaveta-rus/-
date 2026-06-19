let currentTeacher = null;

function showRegister() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('registerScreen').classList.remove('hidden');
}

function showLogin() {
    document.getElementById('registerScreen').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
}

async function register() {
    const name = document.getElementById('regName').value.trim();
    const password = document.getElementById('regPassword').value.trim();

    if (!name || !password) return alert('Заполните все поля');

    const res = await fetch('/api/teacher/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, password })
    });

    const data = await res.json();

    if (data.error) return alert(data.error);

    currentTeacher = data;
    showDashboard();
}

async function login() {
    const name = document.getElementById('loginName').value.trim();
    const password = document.getElementById('loginPassword').value.trim();

    if (!name || !password) return alert('Заполните все поля');

    const res = await fetch('/api/teacher/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, password })
    });

    const data = await res.json();

    if (data.error) return alert(data.error);

    currentTeacher = data;
    showDashboard();
}

function showDashboard() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('registerScreen').classList.add('hidden');
    document.getElementById('dashboard').classList.remove('hidden');

    document.getElementById('teacherName').textContent = currentTeacher.name;
    document.getElementById('classCode').textContent = currentTeacher.classCode;

    loadNotifications();
    loadStudents();
}

async function loadNotifications() {
    const res = await fetch(`/api/teacher/notifications/${currentTeacher.teacherId}`);
    const notifications = await res.json();

    const container = document.getElementById('notificationsList');

    if (!notifications.length) {
        container.innerHTML = '<p style="color:#7f8c8d;text-align:center;">Нет уведомлений ✅</p>';
        return;
    }

    container.innerHTML = notifications.reverse().map(n => `
        <div class="notification-card ${n.read ? '' : 'new'}">
            <strong>👤 ${n.studentName}</strong> — ${n.topic}<br>
            <p style="margin-top:5px;">${n.message}</p>
            <small style="color:#999;">${new Date(n.timestamp).toLocaleString('ru-RU')}</small>
        </div>
    `).join('');
}

async function loadStudents() {
    const res = await fetch(`/api/teacher/students/${currentTeacher.teacherId}`);
    const students = await res.json();

    const container = document.getElementById('studentsList');

    if (!students.length) {
        container.innerHTML = '<p style="color:#7f8c8d;text-align:center;">Пока нет учеников</p>';
        return;
    }

    container.innerHTML = students.map(s => `
        <div class="notification-card">
            <strong>👤 ${s.studentName}</strong><br>
            Тема: ${s.topicName}<br>
            <small>Активность: ${new Date(s.lastActivity).toLocaleString('ru-RU')}</small>
        </div>
    `).join('');
}

function switchTeacherTab(tab) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');

    document.getElementById('notificationsTab').classList.add('hidden');
    document.getElementById('studentsTab').classList.add('hidden');

    if (tab === 'notifications') document.getElementById('notificationsTab').classList.remove('hidden');
    if (tab === 'students') document.getElementById('studentsTab').classList.remove('hidden');
}

function logout() {
    currentTeacher = null;
    document.getElementById('dashboard').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
}