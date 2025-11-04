// ========== КОНФИГУРАЦИЯ ИГРЫ ==========
const CONFIG = {
	player: {
		startX: 180,
		speed: 20,
		width: 60,
		height: 60,
	},
	gameArea: {
		width: 400,
		height: 600,
	},
	items: {
		width: 40,
		height: 40,
		types: [
			{ type: 'bad', class: 'bad1', weight: 0.2 },
			{ type: 'bad', class: 'bad2', weight: 0.2 },
			{ type: 'good', class: 'good1', weight: 0.2 },
			{ type: 'good', class: 'good2', weight: 0.2 },
			{ type: 'good', class: 'good3', weight: 0.2 },
		],
	},
	// Уровни игры - каждый следующий уровень сложнее
	levels: [
		{
			level: 1,
			scoreRequired: 0,
			spawnInterval: 1000,
			fallSpeed: 5,
			name: 'Уровень 1',
		},
		{
			level: 2,
			scoreRequired: 10,
			spawnInterval: 800,
			fallSpeed: 6,
			name: 'Уровень 2',
		},
		{
			level: 3,
			scoreRequired: 25,
			spawnInterval: 650,
			fallSpeed: 7,
			name: 'Уровень 3',
		},
		{
			level: 4,
			scoreRequired: 45,
			spawnInterval: 500,
			fallSpeed: 8,
			name: 'Уровень 4',
		},
		{
			level: 5,
			scoreRequired: 70,
			spawnInterval: 400,
			fallSpeed: 10,
			name: 'Уровень 5 - МАКСИМУМ!',
		},
	],
	sounds: {
		volume: {
			music: 0.3,
			effects: 0.5,
		},
	},
};

// ========== УПРАВЛЕНИЕ ЗВУКОМ ==========
class SoundManager {
	constructor() {
		this.playlist = ['sounds/music1.mp3', 'sounds/music2.mp3', 'sounds/music3.mp3'];
		this.currentTrack = 0;

		this.sounds = {
			music: document.getElementById('bgMusic'),
			catch: document.getElementById('catchSound'),
			gameOver: document.getElementById('gameOverSound'),
		};

		// Инициализируем плейлист
		this.initPlaylist();

		this.muted = false;
		this.musicPlaying = false;

		// Предзагрузка звуков
		Object.values(this.sounds).forEach((sound) => {
			sound.preload = 'auto';
		});
	}

	initPlaylist() {
		// Устанавливаем первый трек
		this.sounds.music.src = this.playlist[this.currentTrack];
	}

	nextTrack() {
		this.currentTrack = (this.currentTrack + 1) % this.playlist.length;
		this.sounds.music.src = this.playlist[this.currentTrack];
		this.sounds.music.load();
		if (this.musicPlaying && !this.muted) {
			this.play('music', CONFIG.sounds.volume.music);
		}
	}

	prevTrack() {
		this.currentTrack = (this.currentTrack - 1 + this.playlist.length) % this.playlist.length;
		this.sounds.music.src = this.playlist[this.currentTrack];
		this.sounds.music.load();
		if (this.musicPlaying && !this.muted) {
			this.play('music', CONFIG.sounds.volume.music);
		}
	}

	play(name, volume = 1.0) {
		if (this.muted || !this.sounds[name]) return;

		const sound = this.sounds[name];
		sound.volume = volume;

		// Для фоновой музыки проверяем завершение трека
		if (name === 'music') {
			sound.onended = () => {
				if (this.musicPlaying && !this.muted) {
					this.nextTrack();
				}
			};
		}

		// Сбрасываем позицию для звуковых эффектов
		if (!sound.loop && name !== 'music') {
			sound.currentTime = 0;
		}

		const playPromise = sound.play();
		if (playPromise !== undefined) {
			playPromise.catch((error) => {
				console.log('Ошибка воспроизведения:', error);
			});
		}
	}

	stop(name) {
		if (!this.sounds[name]) return;
		const sound = this.sounds[name];
		sound.pause();
		sound.currentTime = 0;
	}

	stopAll() {
		Object.values(this.sounds).forEach((sound) => {
			sound.pause();
			sound.currentTime = 0;
		});
	}

	toggleMute() {
		this.muted = !this.muted;
		Object.values(this.sounds).forEach((sound) => {
			sound.muted = this.muted;
		});
		return this.muted;
	}
}

// ========== ИГРОВОЕ СОСТОЯНИЕ ==========
class GameState {
	constructor() {
		this.score = 0;
		this.gameOver = false;
		this.playerX = CONFIG.player.startX;
		this.items = [];
		this.spawnTimer = null;
		this.keysPressed = {};
		this.currentLevel = 0;
		this.currentLevelConfig = CONFIG.levels[0];
		this.missedGoodItems = 0; // ← НОВОЕ
	}

	reset() {
		this.score = 0;
		this.gameOver = false;
		this.playerX = CONFIG.player.startX;
		this.items.forEach((item) => item.destroy());
		this.items = [];
		if (this.spawnTimer) {
			clearInterval(this.spawnTimer);
		}
		this.currentLevel = 0;
		this.currentLevelConfig = CONFIG.levels[0];
		this.missedGoodItems = 0; // ← Сброс
	}

	checkLevelUp() {
		// Проверяем, достигли ли мы следующего уровня
		const nextLevelIndex = this.currentLevel + 1;
		if (nextLevelIndex < CONFIG.levels.length) {
			const nextLevel = CONFIG.levels[nextLevelIndex];
			if (this.score >= nextLevel.scoreRequired) {
				this.currentLevel = nextLevelIndex;
				this.currentLevelConfig = nextLevel;
				return true; // Переход на новый уровень
			}
		}
		return false;
	}
}

// ========== ПАДАЮЩИЙ ПРЕДМЕТ ==========
class FallingItem {
	constructor(game, itemConfig) {
		this.game = game;
		this.isGood = itemConfig.type === 'good';
		this.element = document.createElement('div');
		this.element.classList.add('item');
		this.element.classList.add(itemConfig.class);

		this.x = Math.random() * (CONFIG.gameArea.width - CONFIG.items.width);
		this.y = -CONFIG.items.height;

		this.element.style.left = this.x + 'px';
		this.element.style.top = this.y + 'px';

		game.gameArea.appendChild(this.element);

		this.fallInterval = setInterval(() => this.update(), 30);
	}

	update() {
		if (this.game.state.gameOver) {
			this.destroy();
			return;
		}

		this.y += this.game.state.currentLevelConfig.fallSpeed; // Используем скорость текущего уровня
		this.element.style.top = this.y + 'px';

		// Проверка столкновения
		if (this.checkCollision()) {
			this.handleCatch();
			this.destroy();
			return;
		}

		// Удаление если вышел за пределы
		if (this.y > CONFIG.gameArea.height) {
			if (this.isGood) {
				this.game.state.missedGoodItems++;
				this.game.updateMissed();

				// Проверка на проигрыш
				if (this.game.state.missedGoodItems > 5) {
					this.game.endGame('missed');
				}
			}
			this.destroy();
		}
	}

	checkCollision() {
		const itemRect = this.element.getBoundingClientRect();
		const playerRect = this.game.player.getBoundingClientRect();

		return (
			itemRect.bottom >= playerRect.top &&
			itemRect.top <= playerRect.bottom &&
			itemRect.right >= playerRect.left &&
			itemRect.left <= playerRect.right
		);
	}

	handleCatch() {
		if (this.isGood) {
			this.game.state.score++;
			this.game.updateScore();
			this.game.soundManager.play('catch', CONFIG.sounds.volume.effects);

			// Проверяем переход на новый уровень
			if (this.game.state.checkLevelUp()) {
				this.game.onLevelUp();
			}
		} else {
			this.game.endGame();
		}
	}

	destroy() {
		clearInterval(this.fallInterval);
		if (this.element.parentNode) {
			this.element.remove();
		}
		const index = this.game.state.items.indexOf(this);
		if (index > -1) {
			this.game.state.items.splice(index, 1);
		}
	}
}

// ========== ОСНОВНОЙ ИГРОВОЙ КЛАСС ==========
class Game {
	constructor() {
		this.gameArea = document.getElementById('gameArea');
		this.player = document.getElementById('player');
		this.scoreDisplay = document.getElementById('score');
		this.gameOverScreen = document.getElementById('gameOverScreen');
		this.finalScoreDisplay = document.getElementById('finalScore');
		this.restartButton = document.getElementById('restartButton');
		this.muteButton = document.getElementById('muteButton');
		this.prevTrackButton = document.getElementById('prevTrackButton');
		this.nextTrackButton = document.getElementById('nextTrackButton');
		this.missedDisplay = document.getElementById('missed');

		this.state = new GameState();
		this.soundManager = new SoundManager();

		// Создаем индикатор уровня
		this.createLevelIndicator();

		this.init();
	}

	createLevelIndicator() {
		// Создаем элемент для отображения текущего уровня
		this.levelDisplay = document.createElement('div');
		this.levelDisplay.id = 'levelDisplay';
		this.levelDisplay.style.cssText = `
            position: fixed;
            top: 20px;
            left: 20px;
            padding: 10px 20px;
            background: rgba(0, 0, 0, 0.7);
            color: white;
            border-radius: 5px;
            font-size: 16px;
            font-weight: bold;
            z-index: 100;
        `;
		document.body.appendChild(this.levelDisplay);
		this.updateLevelDisplay();
	}

	updateLevelDisplay() {
		const level = this.state.currentLevelConfig;
		const nextLevelIndex = this.state.currentLevel + 1;
		let text = `${level.name}`;

		if (nextLevelIndex < CONFIG.levels.length) {
			const nextLevel = CONFIG.levels[nextLevelIndex];
			const pointsToNext = nextLevel.scoreRequired - this.state.score;
			text += ` | До след. уровня: ${pointsToNext}`;
		} else {
			text += ` | МАКСИМАЛЬНЫЙ УРОВЕНЬ`;
		}

		this.levelDisplay.textContent = text;
	}

	onLevelUp() {
		// Останавливаем текущий таймер спавна
		if (this.state.spawnTimer) {
			clearInterval(this.state.spawnTimer);
		}

		// Показываем уведомление о повышении уровня
		this.showLevelUpNotification();

		// Обновляем индикатор уровня
		this.updateLevelDisplay();

		// Запускаем новый таймер с обновленной скоростью
		this.state.spawnTimer = setInterval(() => {
			this.spawnItem();
		}, this.state.currentLevelConfig.spawnInterval);
	}

	showLevelUpNotification() {
		const notification = document.createElement('div');
		notification.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px 50px;
            border-radius: 15px;
            font-size: 28px;
            font-weight: bold;
            z-index: 2000;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            animation: levelUpAnim 0.5s ease-out;
        `;

		// Добавляем анимацию
		const style = document.createElement('style');
		style.textContent = `
            @keyframes levelUpAnim {
                0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0; }
                50% { transform: translate(-50%, -50%) scale(1.1); }
                100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
            }
        `;
		document.head.appendChild(style);

		notification.textContent = `🎉 ${this.state.currentLevelConfig.name}! 🎉`;
		document.body.appendChild(notification);

		// Удаляем уведомление через 2 секунды
		setTimeout(() => {
			notification.style.transition = 'opacity 0.3s';
			notification.style.opacity = '0';
			setTimeout(() => notification.remove(), 300);
		}, 2000);
	}

	init() {
		// События
		this.setupEventListeners();

		// Запуск игры
		this.start();
	}

	setupEventListeners() {
		document.addEventListener('keydown', (e) => this.handleKeyDown(e));
		document.addEventListener('keyup', (e) => this.handleKeyUp(e));
		this.restartButton.addEventListener('click', () => this.restart());
		this.muteButton.addEventListener('click', () => this.toggleMute());
		this.prevTrackButton.addEventListener('click', () => this.soundManager.prevTrack());
		this.nextTrackButton.addEventListener('click', () => this.soundManager.nextTrack());

		// Добавляем обработчики для переключения треков
		document.addEventListener('keydown', (e) => {
			if (e.key === 'n' || e.key === 'N') {
				this.soundManager.nextTrack();
			}
			if (e.key === 'p' || e.key === 'P') {
				this.soundManager.prevTrack();
			}
		});

		// Автоматический старт музыки при первом взаимодействии
		const startMusic = () => {
			if (!this.soundManager.musicPlaying && !this.soundManager.muted) {
				this.soundManager.play('music', CONFIG.sounds.volume.music);
				this.soundManager.musicPlaying = true;
			}
			document.removeEventListener('keydown', startMusic);
			document.removeEventListener('click', startMusic);
		};
		document.addEventListener('keydown', startMusic);
		document.addEventListener('click', startMusic);
	}

	handleKeyDown(e) {
		if (this.state.gameOver) return;

		this.state.keysPressed[e.key] = true;

		if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
			this.movePlayer(-1);
		}
		if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
			this.movePlayer(1);
		}
	}

	handleKeyUp(e) {
		this.state.keysPressed[e.key] = false;
	}

	movePlayer(direction) {
		const newX = this.state.playerX + direction * CONFIG.player.speed;
		const maxX = CONFIG.gameArea.width - CONFIG.player.width;

		if (newX >= 0 && newX <= maxX) {
			this.state.playerX = newX;
			this.player.style.left = this.state.playerX + 'px';
		}
	}

	start() {
		this.state.reset();
		this.updateScore();
		this.updateLevelDisplay();
		this.player.style.left = this.state.playerX + 'px';
		this.updateMissed();
		// Запуск генерации предметов с интервалом текущего уровня
		this.state.spawnTimer = setInterval(() => {
			this.spawnItem();
		}, this.state.currentLevelConfig.spawnInterval);
	}

	spawnItem() {
		if (this.state.gameOver) return;

		// Определяем тип предмета на основе весов
		const rand = Math.random();
		let cumulative = 0;
		let selectedItem = CONFIG.items.types[0];

		for (const itemType of CONFIG.items.types) {
			cumulative += itemType.weight;
			if (rand < cumulative) {
				selectedItem = itemType;
				break;
			}
		}

		const item = new FallingItem(this, selectedItem);
		this.state.items.push(item);
	}

	updateScore() {
		this.scoreDisplay.textContent = 'Очки: ' + this.state.score;
		this.updateLevelDisplay();
	}

	updateMissed() {
		this.missedDisplay.textContent = `Пропущено: ${this.state.missedGoodItems} / 5`;
		if (this.state.missedGoodItems >= 5) {
			this.missedDisplay.style.color = '#ff0000';
			this.missedDisplay.style.fontWeight = 'bold';
		}
	}

	endGame(reason = 'bad') {
		this.state.gameOver = true;

		this.soundManager.stop('music');
		this.soundManager.musicPlaying = false;

		setTimeout(() => {
			this.soundManager.play('gameOver', CONFIG.sounds.volume.effects);
		}, 100);

		if (this.state.spawnTimer) {
			clearInterval(this.state.spawnTimer);
		}

		// Формируем сообщение
		let message = 'Ты поймал плохой предмет!';
		if (reason === 'missed') {
			message = 'Ты пропустил слишком много полезных предметов!';
		}

		this.finalScoreDisplay.innerHTML = `
		Твой счёт: ${this.state.score}<br>
		<small style="color: #999;">${message}</small>
	`;

		this.gameOverScreen.classList.add('show');
	}

	restart() {
		// Скрываем экран окончания игры
		this.gameOverScreen.classList.remove('show');

		// Полностью останавливаем все звуки
		this.soundManager.stopAll();

		this.updateMissed();

		// Небольшая задержка перед перезапуском
		setTimeout(() => {
			this.start();

			// Перезапускаем музыку
			if (!this.soundManager.muted) {
				this.soundManager.play('music', CONFIG.sounds.volume.music);
				this.soundManager.musicPlaying = true;
			}
		}, 100);
	}

	toggleMute() {
		const muted = this.soundManager.toggleMute();
		this.muteButton.textContent = muted ? '🔇 Без звука' : '🔊 Звук';

		// Если включаем звук и игра идет, запускаем музыку
		if (!muted && !this.state.gameOver && !this.soundManager.musicPlaying) {
			this.soundManager.play('music', CONFIG.sounds.volume.music);
			this.soundManager.musicPlaying = true;
		}
	}
}

// ========== ЗАПУСК ИГРЫ ==========
const game = new Game();
