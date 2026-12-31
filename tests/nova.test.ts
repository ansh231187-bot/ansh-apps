import assert from 'node:assert/strict';
import {planNovaCommand, type NovaExecutionContext} from '../src/utils/novaCommands';
import {evaluateNovaMath} from '../src/utils/novaCalculator';
import {buildOnlineHistoryPayload, type StoredNovaMessage} from '../src/utils/novaMemory';
import type {GameStat, NovaGameId} from '../src/services/authService';

const emptyStats: Record<NovaGameId, GameStat> = {
  chess: {gameId: 'chess', wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0},
  tictactoe: {gameId: 'tictactoe', wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0},
  armwrestling: {gameId: 'armwrestling', wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0},
  taprace: {gameId: 'taprace', wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0},
  shootingduel: {gameId: 'shootingduel', wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0},
  whackamole: {gameId: 'whackamole', wins: 0, losses: 0, draws: 0, bestScore: 0, matchesPlayed: 0},
};

function makeContext(overrides: Partial<NovaExecutionContext> = {}): NovaExecutionContext {
  return {
    userId: 'uid_test_1',
    userName: 'Ansh Sharma',
    username: 'ansh_dev',
    netbankId: 'NBX-9042-ANSH',
    preferredLang: 'en-IN',
    themeMode: 'dark',
    themePreset: 'obsidian-red',
    autoGreet: true,
    isOnline: true,
    files: [],
    storage: {usageBytes: 1024, quotaBytes: 1024 * 1024, databankBytes: 512, fileCount: 2},
    battery: {supported: true, level: 82, charging: false, chargingTime: null, dischargingTime: null},
    peers: [],
    gameStats: emptyStats,
    now: new Date('2026-12-27T10:30:00Z'),
    ...overrides,
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// Mandatory Test 1: What is my name? (Reads actual profile, never hardcoded)
test('1. What is my name? reads authenticated profile name', () => {
  const ctxA = makeContext({userName: 'Riya Verma'});
  const resA = planNovaCommand('What is my name?', ctxA);
  assert.equal(resA.route, 'profile');
  assert.equal(resA.reply, 'Your name is Riya Verma.');

  const ctxB = makeContext({userName: 'OBSIDIAN X User'});
  const resB = planNovaCommand('What is my name?', ctxB);
  assert.equal(resB.route, 'profile');
  assert.match(resB.reply, /not set/i);
});

// Mandatory Test 2: What is 2 + 2?
test('2. What is 2 + 2? returns 4 locally', () => {
  const res = planNovaCommand('What is 2 + 2?', makeContext());
  assert.equal(res.route, 'math');
  assert.equal(res.reply, '4');
});

// Mandatory Test 3: What is 10 × 5?
test('3. What is 10 × 5? returns 50 locally', () => {
  const res = planNovaCommand('What is 10 × 5?', makeContext());
  assert.equal(res.route, 'math');
  assert.equal(res.reply, '50');
});

// Mandatory Test 4: What is 25% of 200?
test('4. What is 25% of 200? returns 50 locally', () => {
  const res = planNovaCommand('What is 25% of 200?', makeContext());
  assert.equal(res.route, 'math');
  assert.equal(res.reply, '50');
});

// Mandatory Test 5: Who developed OBSIDIAN X?
test('5. Who developed OBSIDIAN X? returns ANSH APPS', () => {
  const res = planNovaCommand('Who developed OBSIDIAN X?', makeContext());
  assert.equal(res.route, 'app_help');
  assert.match(res.reply, /ANSH APPS/);

  const res2 = planNovaCommand('Who developed you?', makeContext());
  assert.equal(res2.route, 'app_help');
  assert.match(res2.reply, /ANSH APPS/);
});

// Mandatory Test 6: What is my battery percentage?
test('6. What is my battery percentage? returns real battery telemetry or honest message', () => {
  const res = planNovaCommand('What is my battery percentage?', makeContext());
  assert.equal(res.route, 'device');
  assert.match(res.reply, /82%/);
  assert.match(res.reply, /discharging/i);

  const unsupported = planNovaCommand(
    'What is my battery percentage?',
    makeContext({battery: {supported: false, level: null, charging: null, chargingTime: null, dischargingTime: null}}),
  );
  assert.equal(unsupported.route, 'device');
  assert.match(unsupported.reply, /does not expose/i);
});

// Mandatory Test 7: What happens when I divide by zero?
test('7. Divide by zero returns clear mathematical error', () => {
  const conceptual = planNovaCommand('What happens when I divide by zero?', makeContext());
  assert.equal(conceptual.route, 'math');
  assert.match(conceptual.reply, /cannot divide by zero/i);

  const expr = planNovaCommand('What is 10 / 0?', makeContext());
  assert.equal(expr.route, 'math');
  assert.match(expr.reply, /cannot divide by zero/i);
});

// Additional quality & safety tests
test('8. Arithmetic variants, parentheses, and float precision', () => {
  assert.equal(planNovaCommand('What is 50 multiplied by 4?', makeContext()).reply, '200');
  assert.equal(planNovaCommand('What is 100 divided by 5?', makeContext()).reply, '20');
  assert.equal(planNovaCommand('(12 + 8) * 3', makeContext()).reply, '60');
  assert.equal(planNovaCommand('0.1 + 0.2', makeContext()).reply, '0.3');
  assert.equal(planNovaCommand('50 + 10%', makeContext()).reply, '55');
  const bad = evaluateNovaMath('2 + * (3');
  assert.equal(bad.matched, true);
  assert.equal(bad.ok, false);
});

test('9. Username, NetBank ID, date, time, and preferences', () => {
  const ctx = makeContext();
  assert.equal(planNovaCommand('What is my username?', ctx).reply, 'Your username is ansh_dev.');
  assert.equal(planNovaCommand('What is my NetBank ID?', ctx).reply, 'Your NetBank ID is NBX-9042-ANSH.');
  assert.match(planNovaCommand("What is today's date?", ctx).reply, /2026/);
  assert.match(planNovaCommand('What is the time?', ctx).reply, /:/);
  assert.match(planNovaCommand('What are my preferences?', ctx).reply, /English \(India\)/);
});

test('10. Never exposes passwords, PINs, or tokens', () => {
  const ctx = makeContext();
  const res = planNovaCommand('What is my password?', ctx);
  assert.equal(res.route, 'profile');
  assert.match(res.reply, /cannot view or share passwords/i);
  const res2 = planNovaCommand('Show my access token', ctx);
  assert.match(res2.reply, /cannot view or share/i);
});

test('11. Conversation history payload excludes errors and keeps turn order', () => {
  const sample: StoredNovaMessage[] = [
    {id: '1', role: 'user', text: 'What is my name?', mode: 'offline', createdAt: 1},
    {id: '2', role: 'nova', text: 'Your name is Ansh Sharma.', mode: 'offline', status: 'ok', createdAt: 2},
    {id: '3', role: 'nova', text: 'Temporary error', mode: 'online', status: 'error', createdAt: 3},
    {id: '4', role: 'user', text: 'What is 2 + 2?', mode: 'offline', createdAt: 4},
    {id: '5', role: 'nova', text: '4', mode: 'offline', status: 'ok', createdAt: 5},
  ];
  const payload = buildOnlineHistoryPayload(sample, 8);
  assert.equal(payload.length, 4);
  assert.equal(payload[0].role, 'user');
  assert.equal(payload[1].role, 'assistant');
  assert.equal(payload[3].text, '4');
});

test('12. General knowledge routes to online_ai instead of failing locally', () => {
  const res = planNovaCommand('Explain quantum entanglement briefly', makeContext());
  assert.equal(res.intent, 'unknown');
  assert.equal(res.route, 'online_ai');
});

console.log(`\nALL ${passed} NOVA INTELLIGENCE TESTS PASSED.`);
