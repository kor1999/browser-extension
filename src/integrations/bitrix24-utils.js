(function (root, factory) {
	const api = factory();

	if (typeof module === 'object' && module.exports) {
		module.exports = api;
	}

	root.ClockifyBitrix24Utils = api;
})(typeof self !== 'undefined' ? self : this, function () {
	const TASK_MARKER_PREFIX = '[clockify-bitrix24-task:';
	const TASK_MARKER_SUFFIX = ']';

	function normalizeProjectName(name) {
		return String(name || '')
			.normalize('NFC')
			.trim()
			.toLowerCase()
			.replace(/\s+/g, ' ');
	}

	function getTaskMarker(taskId) {
		return `${TASK_MARKER_PREFIX}${taskId}${TASK_MARKER_SUFFIX}`;
	}

	function hasTaskMarker(description, taskId) {
		return String(description || '').includes(getTaskMarker(taskId));
	}

	function buildDescription({ title, taskId, url }) {
		return `${title} - Bitrix24 #${taskId}\n${url}\n${getTaskMarker(taskId)}`;
	}

	function extractTaskIdFromUrl(url) {
		const parsed = new URL(url, 'https://b24-0411og.bitrix24.ru');
		const candidates = [
			parsed.searchParams.get('taskId'),
			parsed.searchParams.get('TASK_ID'),
			parsed.searchParams.get('ID'),
			parsed.hash.match(/(?:tasks\/task\/view|task_id=|TASK_ID=|taskId=)\/?(\d+)/i)?.[1],
			parsed.pathname.match(/\/tasks\/task\/view\/(\d+)\//i)?.[1],
			parsed.pathname.match(/\/company\/personal\/user\/\d+\/tasks\/task\/view\/(\d+)\//i)?.[1],
			parsed.pathname.match(/\/workgroups\/group\/\d+\/tasks\/task\/view\/(\d+)\//i)?.[1],
		];

		return candidates.find(Boolean) || null;
	}

	function canonicalTaskUrl(url) {
		const parsed = new URL(url);

		parsed.search = '';
		parsed.hash = '';

		return parsed.toString();
	}

	function formatStopwatch(seconds) {
		const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
		const hours = Math.floor(safeSeconds / 3600);
		const minutes = Math.floor((safeSeconds % 3600) / 60);
		const secs = safeSeconds % 60;

		return [hours, minutes, secs].map(part => String(part).padStart(2, '0')).join(':');
	}

	function formatTotalDuration(seconds) {
		const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
		const hours = Math.floor(safeSeconds / 3600);
		const minutes = Math.floor((safeSeconds % 3600) / 60);

		if (!hours && !minutes) return '0м';
		if (!hours) return `${minutes}м`;
		if (!minutes) return `${hours}ч`;

		return `${hours}ч ${minutes}м`;
	}

	function secondsFromEntry(entry, now = Date.now()) {
		const interval = entry && entry.timeInterval;
		const start = interval && interval.start ? new Date(interval.start).getTime() : null;
		const end = interval && interval.end ? new Date(interval.end).getTime() : now;

		if (!start || Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;

		return Math.floor((end - start) / 1000);
	}

	return {
		TASK_MARKER_PREFIX,
		normalizeProjectName,
		getTaskMarker,
		hasTaskMarker,
		buildDescription,
		extractTaskIdFromUrl,
		canonicalTaskUrl,
		formatStopwatch,
		formatTotalDuration,
		secondsFromEntry,
	};
});
