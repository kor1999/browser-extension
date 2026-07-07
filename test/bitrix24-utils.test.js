const assert = require('assert');
const {
	normalizeProjectName,
	buildDescription,
	extractTaskIdFromUrl,
	formatStopwatch,
	formatTotalDuration,
	hasTaskMarker,
	getTaskMarker,
} = require('../src/integrations/bitrix24-utils');

assert.strictEqual(normalizeProjectName('  Мой   Проект  '), 'мой проект');
assert.strictEqual(normalizeProjectName('Cafe\u0301'), 'café');

assert.strictEqual(
	buildDescription({
		title: 'Сделать отчет',
		taskId: '123',
		url: 'https://b24-0411og.bitrix24.ru/company/personal/user/1/tasks/task/view/123/',
	}),
	[
		'Сделать отчет - Bitrix24 #123',
		'https://b24-0411og.bitrix24.ru/company/personal/user/1/tasks/task/view/123/',
		'[clockify-bitrix24-task:123]',
	].join('\n')
);

assert.strictEqual(
	extractTaskIdFromUrl(
		'https://b24-0411og.bitrix24.ru/company/personal/user/1/tasks/task/view/456/?foo=bar#comments'
	),
	'456'
);
assert.strictEqual(
	extractTaskIdFromUrl('https://b24-0411og.bitrix24.ru/workgroups/group/7/tasks/task/view/789/'),
	'789'
);
assert.strictEqual(
	extractTaskIdFromUrl('https://b24-0411og.bitrix24.ru/some/page/?TASK_ID=321'),
	'321'
);

assert.strictEqual(formatStopwatch(0), '00:00:00');
assert.strictEqual(formatStopwatch(45296), '12:34:56');
assert.strictEqual(formatTotalDuration(0), '0м');
assert.strictEqual(formatTotalDuration(42 * 60), '42м');
assert.strictEqual(formatTotalDuration(3 * 3600), '3ч');
assert.strictEqual(formatTotalDuration(3 * 3600 + 42 * 60 + 59), '3ч 42м');

assert.strictEqual(getTaskMarker('123'), '[clockify-bitrix24-task:123]');
assert.strictEqual(hasTaskMarker('text\n[clockify-bitrix24-task:123]', '123'), true);
assert.strictEqual(hasTaskMarker('text\n[clockify-bitrix24-task:123]', '456'), false);

console.log('Bitrix24 utils tests passed');
