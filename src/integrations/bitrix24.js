(function () {
	if (window.__clockifyBitrix24Loaded) return;

	window.__clockifyBitrix24Loaded = true;
	document.documentElement.dataset.clockifyBitrix24Loaded = 'true';

	const B24_HOST = 'https://b24-0411og.bitrix24.ru';
	const INJECTED_ATTR = 'data-clockify-bitrix24-injected';
	const CACHE_TTL = 60 * 1000;
	const REFRESH_DELAY = 250;
	const utils = window.ClockifyBitrix24Utils || createLocalUtils();
	const browserApi =
		typeof chrome !== 'undefined' && chrome.runtime
			? chrome
			: typeof browser !== 'undefined'
			  ? browser
			  : null;

	let currentTaskKey = null;
	let activeEntry = null;
	let activeTick = null;
	let renderTimer = null;
	const totalsCache = new Map();

	applyStyles(`
		.clockify-bitrix24-widget {
			display: inline-flex;
			align-items: center;
			gap: 8px;
			margin: 0 8px 8px 0;
			vertical-align: middle;
			font: 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
		}
		.clockify-bitrix24-widget.clockify-bitrix24-floating {
			position: fixed;
			top: 86px;
			right: 22px;
			z-index: 2147483647;
			margin: 0;
			padding: 8px;
			border-radius: 8px;
			background: rgba(255, 255, 255, .96);
			box-shadow: 0 8px 24px rgba(31, 45, 61, .18);
		}
		.clockify-bitrix24-button {
			display: inline-flex;
			align-items: center;
			gap: 6px;
			min-height: 28px;
			padding: 4px 10px;
			border: 1px solid rgba(82, 92, 105, .24);
			border-radius: 6px;
			background: rgba(255, 255, 255, .92);
			color: #2f343a;
			cursor: pointer;
			font: inherit;
			font-weight: 600;
			white-space: nowrap;
		}
		.clockify-bitrix24-button:hover { border-color: #03a9f4; color: #087fb4; }
		.clockify-bitrix24-button[data-running="true"] { color: #d44333; }
		.clockify-bitrix24-button:disabled { cursor: default; opacity: .68; }
		.clockify-bitrix24-total,
		.clockify-bitrix24-status {
			color: var(--ui-color-base-70, #6a737f);
			white-space: nowrap;
		}
		.clockify-bitrix24-status { color: #b45b0f; }
		body.bitrix24-dark-theme .clockify-bitrix24-button,
		body.bx-theme-dark .clockify-bitrix24-button,
		.bitrix24-dark-theme .clockify-bitrix24-button,
		.bx-theme-dark .clockify-bitrix24-button {
			background: rgba(39, 45, 53, .96);
			border-color: rgba(255, 255, 255, .24);
			color: #f1f4f7;
		}
		body.bitrix24-dark-theme .clockify-bitrix24-total,
		body.bitrix24-dark-theme .clockify-bitrix24-status,
		body.bx-theme-dark .clockify-bitrix24-total,
		body.bx-theme-dark .clockify-bitrix24-status {
			color: rgba(255, 255, 255, .74);
		}
		body.bitrix24-dark-theme .clockify-bitrix24-widget.clockify-bitrix24-floating,
		body.bx-theme-dark .clockify-bitrix24-widget.clockify-bitrix24-floating {
			background: rgba(39, 45, 53, .96);
			box-shadow: 0 8px 24px rgba(0, 0, 0, .28);
		}
	`);

	scheduleRender();
	window.addEventListener('popstate', scheduleRender);
	window.addEventListener('hashchange', scheduleRender);
	window.addEventListener('focus', refreshCurrentWidget);
	new MutationObserver(scheduleRender).observe(document.body, {
		childList: true,
		subtree: true,
	});

	function scheduleRender() {
		clearTimeout(renderTimer);
		renderTimer = setTimeout(renderBitrixWidget, REFRESH_DELAY);
	}

	async function renderBitrixWidget() {
		if (!location.href.startsWith(B24_HOST)) return;

		const task = getBitrixTaskData();
		const existing = document.querySelector(`.clockify-bitrix24-widget[${INJECTED_ATTR}]`);

		if (!task) {
			document.documentElement.dataset.clockifyBitrix24Status = 'task-not-detected';
			if (existing) existing.remove();
			currentTaskKey = null;
			stopTicker();
			return;
		}

		document.documentElement.dataset.clockifyBitrix24Status = 'task-detected';

		if (currentTaskKey !== task.taskId) {
			currentTaskKey = task.taskId;
			activeEntry = null;
			stopTicker();
		}

		const anchor = findWidgetAnchor();
		const isFallbackAnchor = anchor === document.body;

		let widget = existing;
		if (!widget) {
			widget = createWidget();
		}
		widget.classList.toggle('clockify-bitrix24-floating', isFallbackAnchor);

		if (widget.dataset.taskId !== task.taskId) {
			widget.dataset.taskId = task.taskId;
			widget.querySelector('.clockify-bitrix24-status').textContent = '';
			widget.querySelector('.clockify-bitrix24-total').textContent = 'Clockify: ...';
		}

		if (widget.parentElement !== anchor) {
			anchor.prepend(widget);
		}
		document.documentElement.dataset.clockifyBitrix24Status = isFallbackAnchor
			? 'fallback-anchor'
			: 'widget-injected';

		widget.__clockifyBitrixTask = task;
		await refreshWidget(widget, task);
	}

	function createWidget() {
		const widget = document.createElement('span');
		const button = document.createElement('button');
		const total = document.createElement('span');
		const status = document.createElement('span');

		widget.className = 'clockify-bitrix24-widget';
		widget.setAttribute(INJECTED_ATTR, 'true');
		button.type = 'button';
		button.className = 'clockify-bitrix24-button';
		total.className = 'clockify-bitrix24-total';
		status.className = 'clockify-bitrix24-status';

		button.addEventListener('click', onButtonClick);
		widget.append(button, total, status);

		return widget;
	}

	async function onButtonClick(event) {
		event.preventDefault();
		event.stopPropagation();

		const widget = event.currentTarget.closest('.clockify-bitrix24-widget');
		const task = widget && widget.__clockifyBitrixTask;
		if (!task) return;

		const button = widget.querySelector('.clockify-bitrix24-button');
		const status = widget.querySelector('.clockify-bitrix24-status');
		button.disabled = true;
		status.textContent = '';

		try {
			const inProgress = await sendMessage({ eventName: 'getEntryInProgress' });
			const current = inProgress && inProgress.data;

			if (current && utils.hasTaskMarker(current.description, task.taskId)) {
				await sendMessage({
					eventName: 'endInProgress',
					options: {
						endedFromIntegration: true,
						integrationName: 'Bitrix24',
					},
				});
			} else {
				const match = await resolveClockifyProject(task.projectName);
				if (match.message) status.textContent = match.message;

				await sendMessage({
					eventName: 'startWithDescription',
					options: {
						description: utils.buildDescription(task),
						projectId: match.project ? match.project.id : null,
						projectName: null,
						taskName: null,
						taskId: null,
						tagNames: null,
						billable: null,
						integrationName: 'Bitrix24',
						isStartedFromIntegration: true,
					},
				});
			}

			totalsCache.delete(task.taskId);
			await refreshWidget(widget, task, { forceTotal: true });
		} catch (error) {
			debug('Clockify request failed', error && (error.status || error.message || error));
			status.textContent = 'Clockify недоступен';
		} finally {
			button.disabled = false;
		}
	}

	async function refreshCurrentWidget() {
		const widget = document.querySelector(`.clockify-bitrix24-widget[${INJECTED_ATTR}]`);
		if (!widget || !widget.__clockifyBitrixTask) return;

		await refreshWidget(widget, widget.__clockifyBitrixTask);
	}

	async function refreshWidget(widget, task, options = {}) {
		const status = widget.querySelector('.clockify-bitrix24-status');

		try {
			const [inProgress, totalSeconds] = await Promise.all([
				sendMessage({ eventName: 'getEntryInProgress' }),
				getTotalSeconds(task, options.forceTotal),
			]);

			activeEntry = inProgress && inProgress.data ? inProgress.data : null;
			updateButton(widget, task);
			updateTotal(widget, totalSeconds, task);
		} catch (error) {
			debug('Refresh failed', error && (error.status || error.message || error));
			status.textContent = 'Clockify недоступен';
			widget.querySelector('.clockify-bitrix24-button').textContent = 'Clockify недоступен';
		}
	}

	async function getTotalSeconds(task, force) {
		const cached = totalsCache.get(task.taskId);
		if (!force && cached && Date.now() - cached.storedAt < CACHE_TTL) {
			return cached.seconds;
		}

		const response = await sendMessage({
			eventName: 'getBitrix24TimeTotal',
			options: {
				taskId: task.taskId,
			},
		});
		const seconds = response && Number(response.data && response.data.totalSeconds);
		const safeSeconds = Number.isFinite(seconds) ? seconds : 0;
		totalsCache.set(task.taskId, { seconds: safeSeconds, storedAt: Date.now() });

		return safeSeconds;
	}

	async function resolveClockifyProject(projectName) {
		if (!projectName) return { project: null, message: '' };

		const response = await sendMessage({
			eventName: 'findBitrix24ClockifyProject',
			options: {
				projectName,
			},
		});
		const data = response && response.data;

		if (data && data.status === 'single') return { project: data.project, message: '' };
		if (data && data.status === 'multiple') {
			return { project: null, message: 'Несколько совпадающих проектов Clockify' };
		}

		return { project: null, message: 'Проект Clockify не найден' };
	}

	function updateButton(widget, task) {
		const button = widget.querySelector('.clockify-bitrix24-button');
		const isRunning = activeEntry && utils.hasTaskMarker(activeEntry.description, task.taskId);

		button.dataset.running = String(Boolean(isRunning));

		if (!isRunning) {
			stopTicker();
			button.textContent = 'Clockify  ▶ Start';
			return;
		}

		startTicker(widget, task);
	}

	function updateTotal(widget, totalSeconds, task) {
		const isRunning = activeEntry && utils.hasTaskMarker(activeEntry.description, task.taskId);
		const runningSeconds = isRunning ? utils.secondsFromEntry(activeEntry) : 0;
		widget.querySelector('.clockify-bitrix24-total').textContent = `Clockify: ${utils.formatTotalDuration(
			totalSeconds + runningSeconds
		)}`;
	}

	function startTicker(widget, task) {
		stopTicker();
		tick(widget, task);
		activeTick = setInterval(() => tick(widget, task), 1000);
	}

	function stopTicker() {
		if (activeTick) clearInterval(activeTick);
		activeTick = null;
	}

	function tick(widget, task) {
		if (!activeEntry || !utils.hasTaskMarker(activeEntry.description, task.taskId)) return;

		const elapsed = utils.secondsFromEntry(activeEntry);
		widget.querySelector('.clockify-bitrix24-button').textContent = `Clockify  ■ Stop · ${utils.formatStopwatch(
			elapsed
		)}`;
		const cached = totalsCache.get(task.taskId);
		if (cached) updateTotal(widget, cached.seconds, task);
	}

	function getBitrixTaskData() {
		const taskId = getTaskId();
		const title = getTaskTitle();

		if (!taskId || !title) {
			debug('Task skipped', { hasTaskId: Boolean(taskId), hasTitle: Boolean(title) });
			return null;
		}

		return {
			taskId,
			title,
			url: utils.canonicalTaskUrl(location.href),
			projectName: getProjectName(),
		};
	}

	function getTaskId() {
		return (
			utils.extractTaskIdFromUrl(location.href) ||
			getAttributeValue('[data-task-id]', 'data-task-id') ||
			getAttributeValue('[data-id][data-task-view-id]', 'data-id') ||
			findTextMatch(document.body, /(?:Задача|Task)\s*#?\s*(\d+)/i)
		);
	}

	function getTaskTitle() {
		const selectors = [
			'[data-role="task-title"]',
			'[data-bx-id="task-edit-title"]',
			'.tasks-task-info-title',
			'.tasks-task-detail-title',
			'.task-detail-title',
			'.side-panel-content h1',
			'h1',
		];

		for (const selector of selectors) {
			const value = getCleanText(selector);
			if (value && !/^\s*(задача|task)\s*#?\d+\s*$/i.test(value)) return value;
		}

		const title = document.title.replace(/\s*-\s*Bitrix24.*$/i, '').trim();
		return title || null;
	}

	function getProjectName() {
		const selectors = [
			'[data-role="task-group"] a',
			'[data-role="task-project"] a',
			'.tasks-task-group a',
			'.tasks-field-group a',
			'.task-detail-group a',
			'.side-panel-content a[href*="/workgroups/group/"]',
		];

		for (const selector of selectors) {
			const value = getCleanText(selector);
			if (value) return value.replace(/^(проект|группа|project|group)\s*:\s*/i, '').trim();
		}

		const label = findLabelValue(/^(проект|рабочая группа|группа|project|workgroup|group)$/i);
		return label || null;
	}

	function findWidgetAnchor() {
		const selectors = [
			'.tasks-task-info-title',
			'.tasks-task-detail-header',
			'.task-detail-title',
			'.side-panel-content h1',
			'h1',
		];

		for (const selector of selectors) {
			const element = document.querySelector(selector);
			if (!element) continue;

			const container =
				element.closest('.tasks-task-info, .tasks-task-detail-header, .side-panel-content') ||
				element.parentElement;
			if (container) return container;
		}

		return document.body;
	}

	function getAttributeValue(selector, attribute) {
		const element = document.querySelector(selector);
		const value = element && element.getAttribute(attribute);
		return value && /^\d+$/.test(value) ? value : null;
	}

	function getCleanText(selector) {
		const element = document.querySelector(selector);
		return element ? normalizeText(element.textContent) : null;
	}

	function normalizeText(value) {
		return String(value || '').replace(/\s+/g, ' ').trim() || null;
	}

	function findTextMatch(root, pattern) {
		const value = root && root.textContent ? root.textContent.match(pattern) : null;
		return value ? value[1] : null;
	}

	function findLabelValue(labelPattern) {
		const nodes = Array.from(document.querySelectorAll('td, div, span, label')).slice(0, 600);

		for (const node of nodes) {
			const label = normalizeText(node.textContent);
			if (!label || !labelPattern.test(label)) continue;

			const siblingText = normalizeText(node.nextElementSibling && node.nextElementSibling.textContent);
			if (siblingText && !labelPattern.test(siblingText)) return siblingText;
		}

		return null;
	}

	function sendMessage(payload) {
		return new Promise((resolve, reject) => {
			if (!browserApi || !browserApi.runtime) {
				reject(new Error('Clockify runtime is not available'));
				return;
			}

			browserApi.runtime.sendMessage(payload, response => {
				const runtimeError = browserApi.runtime.lastError;
				if (runtimeError) {
					reject(runtimeError);
					return;
				}

				if (typeof response === 'string') {
					reject(new Error(response));
					return;
				}

				resolve(response);
			});
		});
	}

	function debug(message, details) {
		if (localStorage.clockifyBitrixDebug !== 'true') return;
		console.debug('[Clockify Bitrix24]', message, details || '');
	}

	function createLocalUtils() {
		return {
			hasTaskMarker(description, taskId) {
				return String(description || '').includes(`[clockify-bitrix24-task:${taskId}]`);
			},
			buildDescription({ title, taskId, url }) {
				return `${title} - Bitrix24 #${taskId}\n${url}\n[clockify-bitrix24-task:${taskId}]`;
			},
			extractTaskIdFromUrl(url) {
				const parsed = new URL(url, B24_HOST);
				const candidates = [
					parsed.searchParams.get('taskId'),
					parsed.searchParams.get('TASK_ID'),
					parsed.hash.match(/(?:tasks\/task\/view|task_id=|TASK_ID=|taskId=)\/?(\d+)/i)?.[1],
					parsed.pathname.match(/\/tasks\/task\/view\/(\d+)\//i)?.[1],
				];
				return candidates.find(Boolean) || null;
			},
			canonicalTaskUrl(url) {
				const parsed = new URL(url);
				parsed.search = '';
				parsed.hash = '';
				return parsed.toString();
			},
			formatStopwatch(seconds) {
				const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
				const hours = Math.floor(safeSeconds / 3600);
				const minutes = Math.floor((safeSeconds % 3600) / 60);
				const secs = safeSeconds % 60;
				return [hours, minutes, secs].map(part => String(part).padStart(2, '0')).join(':');
			},
			formatTotalDuration(seconds) {
				const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
				const hours = Math.floor(safeSeconds / 3600);
				const minutes = Math.floor((safeSeconds % 3600) / 60);
				if (!hours && !minutes) return '0м';
				if (!hours) return `${minutes}м`;
				if (!minutes) return `${hours}ч`;
				return `${hours}ч ${minutes}м`;
			},
			secondsFromEntry(entry, now = Date.now()) {
				const interval = entry && entry.timeInterval;
				const start = interval && interval.start ? new Date(interval.start).getTime() : null;
				const end = interval && interval.end ? new Date(interval.end).getTime() : now;
				if (!start || Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
				return Math.floor((end - start) / 1000);
			},
		};
	}
})();
