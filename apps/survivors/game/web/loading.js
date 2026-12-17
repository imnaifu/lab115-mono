/* The loading page (.98, the user: 做个酷炫的加载页面): builds what loading.css draws into
   Godot's status overlay (#status) and keeps it moving with the download. Godot's shell writes
   the progress into its own <progress id="status-progress"> (value / max, no value while it
   doesn't know yet); this reads it back every frame, so nothing in the shell has to change.
   When the game starts, the shell removes #status and all of this with it. Loaded from the
   page's head (export_presets.cfg, html/head_include), before the body exists. */
(function () {
	var TEXT = {
		zh: {
			title: '大厂幸存者',
			tip: '小贴士',
			booting: '下载完了，正在开机…',
			// Kept to what the game has now (0.4.2): no 打卡, 培训, 年终奖 or 无尽模式 since 0.4.0 and
			// no clear since 0.4.1; ten minutes and a score since 0.11.0, 加班 after them since 0.12.0.
			tips: [
				'一局 10 分钟，打死的怪越难打，分越高',
				'10 分钟后不结束，开始加班：怪更硬、打人更疼，能多拿一分是一分',
				'武器全自动攻击，你只管走位',
				'技能靠击杀充能，充满了点右上角就能放',
				'每两分钟来一个 boss，打掉有 1000 分起，还能选一张卡',
				'每局能刷新一次升级卡',
				'星星走近就会自动吸过来，捡满就升级',
				'快递里有珍珠奶茶回血，午休让所有怪都定住',
				'运气越高，越容易抽到稀有的升级卡',
				'每局开局都一样，比的是这一局怎么选',
				// Three that aren't help at all (0.5.11, the user: 游戏能多一些梗).
				'本游戏没有 bug，只有 feature',
				'加载慢？在等 CI',
				'据统计，Deadline 从不迟到'
			]
		},
		en: {
			title: 'Tech Survivors',
			tip: 'TIP',
			booting: 'Downloaded. Booting up…',
			tips: [
				'A run is 10 minutes; the tougher the enemy, the more points',
				'Past 10 minutes comes overtime: tougher enemies, harder hits, every point counts',
				'Weapons fire on their own; you just move',
				'Kills charge your skill; tap the button top right when it\'s full',
				'A boss every two minutes: 1,000 points or more, and a card to pick',
				'One reroll of the level-up cards a run',
				'Walk close to stars and they fly to you; enough of them and you level up',
				'Parcels hold bubble tea to heal, and naps that stop every enemy in its tracks',
				'The more Luck, the rarer the level-up cards',
				'Every run starts the same; it\'s your picks that count',
				'This game has no bugs, only features',
				'Loading slowly? It\'s waiting on CI',
				'Studies show Deadlines are never late'
			]
		}
	};
	// The language for someone who hasn't picked one (0.5.11, the user: 根据设备/浏览器的语言自动选择):
	// Chinese when the device reads Chinese, English for everyone else. Inside WeChat its own
	// setting counts (Language/zh_CN at the end of its user agent): plenty of people keep WeChat in
	// Chinese on a phone set to English. Elsewhere any Chinese among the browser's languages counts,
	// not just the first: the game is made for Chinese players first. The game asks this too
	// (Lang.setup), so both make the same call.
	function detectLanguage() {
		var agent = navigator.userAgent || '';
		var wechat = agent.match(/MicroMessenger.*\bLanguage\/([A-Za-z_-]+)/);
		if (wechat) {
			return /^zh/i.test(wechat[1]) ? 'zh' : 'en';
		}
		var languages = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
		for (var i = 0; i < languages.length; i++) {
			if (/^zh/i.test(languages[i])) {
				return 'zh';
			}
		}
		return 'en';
	}
	window.survivorsDetectLanguage = detectLanguage;
	// The language the game showed last, mirrored to localStorage by Lang.apply (the player's pick,
	// or what was detected); detected when there's none yet.
	var language = detectLanguage();
	try {
		var shown = localStorage.getItem('survivors-language');
		if (shown === 'en' || shown === 'zh') {
			language = shown;
		}
	} catch (error) {}
	var text = TEXT[language];
	document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
	document.title = text.title;

	// Positions of the stars along the bar, as fractions of it.
	var STARS = [0.18, 0.36, 0.54, 0.72, 0.9];
	var TIP_SECONDS = 3.2;
	// How quickly the shown progress catches up with the real one, per frame: the shell's
	// reports come in steps, and the runners shouldn't jump.
	var EASE = 0.12;

	function element(tag, className, parent) {
		var node = document.createElement(tag);
		if (className) {
			node.className = className;
		}
		if (parent) {
			parent.appendChild(node);
		}
		return node;
	}

	function picture(name, className, parent, extension) {
		var image = element('img', className, parent);
		image.src = 'loading/' + name + '.' + (extension || 'svg');
		image.alt = '';
		image.draggable = false;
		// Without the art (a local export without tools/export_web.sh), leave a gap, not a
		// broken image.
		image.onerror = function () {
			image.style.visibility = 'hidden';
		};
		return image;
	}

	function shuffled(list) {
		var copy = list.slice();
		for (var i = copy.length - 1; i > 0; i--) {
			var j = Math.floor(Math.random() * (i + 1));
			var held = copy[i];
			copy[i] = copy[j];
			copy[j] = held;
		}
		return copy;
	}

	function build() {
		var status = document.getElementById('status');
		var native = document.getElementById('status-progress');
		var notice = document.getElementById('status-notice');
		if (!status || !native) {
			return;
		}
		if (language === 'en') {
			status.classList.add('ld-en');
		}
		element('div', 'ld-blob ld-blob-sky', status);
		element('div', 'ld-blob ld-blob-mint', status);
		var page = element('div', 'ld');
		// Before the shell's notice, so a failure reads under the name.
		status.insertBefore(page, notice);

		var title = element('h1', 'ld-title', page);
		// The logo's badge (0.5.8) hangs off the name's left (loading.css), dropping in first.
		picture('logo_badge', 'ld-logo', title);
		Array.prototype.forEach.call(text.title, function (character, index) {
			if (character === ' ') {
				element('span', 'ld-space', title);
				return;
			}
			var letter = element('span', 'ld-letter', title);
			letter.textContent = character;
			letter.style.setProperty('--i', index);
		});

		var race = element('div', 'ld-race', page);
		var course = element('div', 'ld-course', race);
		var lane = element('div', 'ld-lane', course);
		var stars = STARS.map(function (at) {
			var star = picture('star_gold', 'ld-star', lane);
			star.style.left = at * 100 + '%';
			star.style.animationDelay = -at * 2 + 's';
			return star;
		});
		var pack = element('div', 'ld-pack', lane);
		picture('bug', 'ld-runner', pack);
		picture('ping', 'ld-runner', pack);
		picture('ghost404', 'ld-runner ld-ghost', pack);
		var hero = element('div', 'ld-hero', pack);
		element('span', 'ld-puff', hero);
		element('span', 'ld-puff', hero);
		picture('coder', '', hero);
		var bar = element('div', 'ld-bar', course);
		element('div', 'ld-fill', bar);
		var percent = element('div', 'ld-pct', race);
		percent.textContent = '0%';

		var tip = element('div', 'ld-tip', page);
		// soco-st's office block under the tip (0.7.1, the user: 图都做), fading in as the page
		// settles; loading.css hides it where the screen is too short for it.
		picture('office_campus', 'ld-office', page, 'png');
		var tips = shuffled(text.tips);
		var tipIndex = 0;
		var tipShownAt = performance.now();
		var booting = false;
		function showTip() {
			tip.innerHTML = '';
			element('b', '', tip).textContent = text.tip;
			tip.appendChild(document.createTextNode(tips[tipIndex % tips.length]));
		}
		showTip();

		var shown = 0;
		function frame(now) {
			// Gone once the game is up (the shell removes #status).
			if (!status.isConnected) {
				return;
			}
			if (notice && notice.style.display === 'block') {
				status.classList.add('ld-failed');
				return;
			}
			var max = native.hasAttribute('max') ? Number(native.max) : 0;
			var target = max > 0 && native.hasAttribute('value') ? Math.min(Number(native.value) / max, 1) : 0;
			shown += (target - shown) * EASE;
			if (target - shown < 0.001) {
				shown = target;
			}
			course.style.setProperty('--p', shown.toFixed(4));
			percent.textContent = Math.floor(shown * 100) + '%';
			stars.forEach(function (star, index) {
				if (shown >= STARS[index] && !star.classList.contains('ld-got')) {
					star.classList.add('ld-got');
				}
			});
			// All downloaded: the engine still has to compile and start, which takes a moment.
			if (target >= 1 && shown >= 0.999 && !booting) {
				booting = true;
				tip.textContent = text.booting;
				tip.classList.remove('ld-fade');
			}
			if (!booting && now - tipShownAt > TIP_SECONDS * 1000) {
				tipShownAt = now;
				// Out, swap, back in (the fade is loading.css's transition).
				tip.classList.add('ld-fade');
				setTimeout(function () {
					if (booting) {
						return;
					}
					tipIndex += 1;
					showTip();
					tip.classList.remove('ld-fade');
				}, 250);
			}
			requestAnimationFrame(frame);
		}
		requestAnimationFrame(frame);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', build);
	} else {
		build();
	}
}());
