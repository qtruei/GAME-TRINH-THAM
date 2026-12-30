import test from 'node:test';
import { endingScene } from '../wwwroot/js/gameplay/endingScenes.js';
import assert from 'node:assert/strict';
import {
  createMysteryDeductionController as create, MYSTERY_LOGIC_GATES as gates,
  MYSTERY_TRIAL_ROUNDS as rounds, MYSTERY_TRUE_INDICTMENT as truth, getSobrietyZone, MYSTERY_ENDINGS,
} from '../wwwroot/js/gameplay/mysteryDeductionSystem.js';
import { M13 } from '../wwwroot/js/gameplay/storyBranchSystem.js';
import { createRunSave } from '../wwwroot/js/gameplay/runSave.js';

test('reused survival results match independent ticks without changing earlier snapshots', () => {
  const live = create(), reference = create();
  const first = live.tickSurvival(0);
  const original = reference.tickSurvival(0);
  const output = {blackoutResult: 'stale'};
  for (let i = 0; i < 360; i++) {
    const input = {isSprinting: i < 120, isInTrespassZone: true,
      playerStamina01: i / 360, lanternMode: i % 3, isHiddenInBanana: i > 300};
    assert.equal(live.tickSurvival(1 / 60, input, output), output);
    assert.deepEqual(output, reference.tickSurvival(1 / 60, input));
    const frame = live.readFrame().survival;
    const snapshot = reference.getSurvivalSnapshot();
    for (const key of ['hoursRemaining', 'dayNumber', 'watchName', 'isDeepCurfew']) {
      assert.equal(frame[key], snapshot[key]);
    }
  }
  assert.deepEqual(first, original);
});

test('radar mirrors discoveries and carried items across discovery, reset and restore', () => {
  const game = create();
  const mirror = new Set();
  function check() {
    const state = game.getStateSnapshot();
    assert.equal(game.syncRadar(mirror), state.carriedTangibles.length);
    assert.deepEqual(mirror, new Set(state.discoveredClueIds));
  }
  check();
  assert.ok(game.discoverClue('clue-vet-dao-nguc', {lanternMode:2}).ok);
  check();
  mirror.delete('clue-vet-dao-nguc');
  mirror.add('stale');
  check();
  const saved = game.exportRun();
  game.resetAll();
  check();
  game.restoreRun(saved);
  check();
});

test('KT02: a forced return never adds flight suspicion, even after reload', () => {
  const c = create();
  const before = c.exportRun();
  c.drinkWineSip();
  assert.equal(c.exportRun().softFailCount, 1);
  for (const run of [c, create()]) {
    if (run !== c) run.restoreRun(c.exportRun());
    assert.equal(run.leaveScene(), false);
    assert.equal(run.storyState().opening, null);
    assert.equal(run.exportRun().suspicion, before.suspicion + 20);
    assert.equal(run.exportRun().hoursRemaining, before.hoursRemaining - 6);
  }
  const voluntary = create();
  assert.ok(voluntary.leaveScene());
  assert.equal(voluntary.exportRun().suspicion, before.suspicion + 10);
});

test('VD17: only a confirmed save clears a transient network alert', async t => {
  const notices = [];
  const responses = [503, 200, 409];
  t.mock.method(globalThis, 'fetch', async () => new Response(
    JSON.stringify({ revision: 1, runId: 'test' }), { status: responses.shift() }));
  t.mock.method(console, 'warn', () => {});
  const run = createRunSave({ revision: 0, runId: 'test' }, false, text => notices.push(text));
  assert.equal(await run.save({}), false);
  assert.match(notices[0], /Chưa lưu/);
  assert.equal(await run.save({}), true);
  assert.equal(notices[1], '');
  assert.equal(await run.save({}), false);
  assert.match(notices[2], /tab khác/);
});

test('VD18: free kiln supply is independent of the carried flask', () => {
  const c = create();
  c.setSobriety(20);
  c.addInventory({ wineSips: -2 });
  assert.equal(c.drinkWineSip().ok, false);
  const sip = c.drinkWineSip({ freeSip: true });
  assert.equal(sip.sobriety, 44);
  assert.equal(sip.wineSipsRemaining, 0);
  assert.equal(c.drinkWineSip().ok, false);
  c.addInventory({ wineSips: 1 });
  assert.equal(c.drinkWineSip({ freeSip: true }).wineSipsRemaining, 1);
});

test('VD01/10: ten consecutive rests retain decimal hours and match the current watch', () => {
  const c = create();
  c.setHoursRemaining(65.7);
  for (let i = 1; i <= 10; i++) {
    const result = c.restAtKiln(6);
    const { dayNumber, watchName, hoursRemaining } = c.getState().survival;
    assert.equal(hoursRemaining.toFixed(1), (65.7 - 6*i).toFixed(1));
    assert.ok(result.message.includes(hoursRemaining.toFixed(1).replace('.', ',') + ' giờ · Ngày ' + dayNumber + ' · ' + watchName));
  }
  assert.equal(c.restAtKiln(6).endingId, 'ending-3-bad');
});

test('VD11: capture identifies the specific limit reached', () => {
  const c = create();
  c.setSuspicion(80);
  const caught = c.applySoftFail();
  assert.equal(caught.reason, 'suspicion_100');
  assert.match(caught.message, /80% → 100%/);
  const late = create();
  late.setHoursRemaining(5.7);
  const timeout = late.applySoftFail();
  assert.equal(timeout.reason, 'timeout_72h');
  assert.match(timeout.message, /72 giờ/);
  assert.doesNotMatch(timeout.message, /100%/);
});

test('Live HUD tracks full snapshots across ticks, decisions, restore and reset', () => {
  const c = create();
  const view = c.readFrame();
  function compare() {
    const full = c.getState();
    assert.equal(c.readFrame(), view);
    for (const key of Object.keys(view.survival)) {
      assert.deepEqual(view.survival[key], full.survival[key], key);
    }
    assert.equal(view.raw.story.priority, full.story.priority);
    assert.equal(view.raw.story.ledger, full.story.ledger);
    assert.deepEqual([...view.solvedGatesSet], full.solvedGates);
    assert.equal(c.hasEatenPorridge(), full.hasEatenChaoHanh);
    assert.equal(view.trial?.ended ?? false, full.trial.ended);
  }
  compare();
  c.chooseStory('flee');
  c.setSobriety(45);
  const initial = c.exportRun();
  for (let i = 0; i < 50; i++) {
    c.tickSurvival(.05, {isSprinting:true, isInTrespassZone:true});
    compare();
  }
  c.drinkWineSip();
  compare();
  c.restoreRun(initial);
  compare();
  c.resetAll();
  compare();
});

test('Removing an accusation clears both the wall and indictment after reload', () => {
  const c = create();
  const id = c.getSuspects()[0].id;
  c.setSuspectStamp(id, 'accused');
  assert.equal(c.getState().accusedSuspectId, id);
  c.setSuspectStamp(id, 'suspect');
  assert.equal(reload(c).getState().accusedSuspectId, '');
  c.setSuspectStamp(id, 'accused');
  c.setIndictmentSlot('culprit', '');
  assert.equal(reload(c).getState().accusedSuspectId, '');
});

function reload(c) {
  const next = create();
  next.restoreRun(JSON.parse(JSON.stringify(c.exportRun())));
  assert.deepEqual(next.exportRun(), c.exportRun());
  return next;
}

function route(opening = 'inspect', ally = 'thi', path = 'dinh') {
  const c = create();
  assert.deepEqual(c.getState().discoveredClueIds, []);
  if (opening === 'inspect') assert.ok(c.discoverClue('clue-vet-dao-nguc',{lanternMode:2}).ok);
  else assert.ok(c.leaveScene());
  assert.equal(c.storyState().opening, opening);
  assert.equal(c.leaveScene(), false);
  const npc = ally === 'thi' ? 'npc-thi-no' : 'npc-tu-lang';
  assert.ok(c.storyTalk(npc));
  const once = c.exportRun();
  c.storyTalk(npc);
  assert.deepEqual(c.exportRun(), once);
  assert.equal(c.storyState().ally, ally);
  if (path === 'tao') assert.ok(c.storyTalk('npc-doi-tao'));
  c.setSobriety(45);
  c.setLanternMode(2);
  return c;
}

function investigate(c, count = 4) {
  const selected = gates.slice(0, count);
  for (const g of selected) for (const id of g.requiredClues) assert.ok(c.discoverClue(id).ok, id);
  c.stashCluesToKilnWall();
  if (count >= 3) assert.ok(c.runExperiment('wash_silk_thread').ok);
  for (const g of selected) assert.ok(c.evaluateGateAttempt(g.id, g.requiredClues).ok);
  assert.equal(c.getState().solvedGates.length, count);
}

function win(c) {
  assert.equal(c.triggerSecretRiverBargain().ok, false);
  assert.ok(c.startTrial().ok);
  for (const r of rounds) {
    if (r.requiresProvocation) assert.ok(c.submitTrialProvocation(r.provocationChoices.find(x => x.isCorrect).id).ok);
    assert.ok(c.submitTrialEvidence(r.acceptedClueIds[0]).correct, r.id);
  }
  assert.equal(c.getTrialState().phase, 'finale_choice');
  assert.equal(c.chooseFinalePath('invalid').ok, false);
}

for (const a of ['inspect','flee']) for (const b of ['thi','lang']) for (const d of ['dinh','tao']) {
  test([a,b,d].join(' / '), () => {
    const base = route(a,b,d);
    investigate(base);
    for (const action of ['refuse_offer','burn_ledger','secret_bargain']) {
      let c = reload(base);
      const rescue = action === 'refuse_offer';
      assert.ok(c.chooseStory(rescue ? 'rescue' : 'keep'));
      c = reload(c);
      c.discoverClue(M13);
      c.stashCluesToKilnWall();
      assert.equal(c.getState().hasOriginalLedger, !rescue);
      win(c);
      c = reload(c);
      if (rescue) assert.equal(c.triggerSecretRiverBargain().ok, false);
      const expected = action === 'secret_bargain' ? 'ending-2-secret' : 'ending-1-true';
      assert.equal(c.chooseFinalePath(action).endingId, expected);
      assert.equal(c.chooseFinalePath(action).ok, false);
      assert.equal(reload(c).getTrialState().endingId, expected);
    }
  });
}

for (const [id, ending] of [['npc-doi-tao',4],['npc-lao-hac',5],['npc-ong-giao',5],['npc-tu-lang',6]]) {
  test(id, () => {
    const c = route();
    c.setSuspectStamp(id, 'accused');
    assert.equal(c.getTrialState().ended, false);
    assert.ok(c.startTrial().isWrongAccusation);
    assert.equal(c.chooseFinalePath('burn_ledger').ok, false);
    assert.ok(reload(c).chooseFinalePath('accept_wrong_verdict').endingId.startsWith('ending-' + ending));
  });
}
test('E6 inconsistent indictment', () => {
  const c = route();
  for (const [slot,value] of Object.entries(truth)) c.setIndictmentSlot(slot,value);
  c.setIndictmentSlot('weapon',c.getIndictmentOptions().weapon.find(w=>w.id!==truth.weapon).id);
  assert.ok(c.startTrial().isWrongAccusation);
  assert.equal(c.chooseFinalePath('accept_wrong_verdict').endingId,'ending-6-the-mang');
});
test('E7 requires ferryman, cannot replace verdict', () => {
  const c = route('flee');
  assert.equal(c.escapeVillage().ok, false);
  c.storyTalk('npc-lao-lai-do');
  assert.equal(c.escapeVillage().endingId, 'ending-7-escape');
  assert.equal(c.startTrial().ok, false);
  assert.equal(c.escapeVillage().ok, false);
});
test('M13 confiscation, recovery and surrender', () => {
  const c = route();
  assert.ok(c.discoverClue(M13).ok);
  c.applySoftFail();
  assert.equal(c.storyState().ledger,'confiscated');
  c.discoverClue(M13);
  c.stashCluesToKilnWall();
  assert.ok(c.chooseStory('rescue'));
  c.applySoftFail();
  assert.equal(reload(c).storyState().ledger,'surrendered');
  c.resetAll();
  assert.equal(c.storyState().step,null);
});
test('E3 early, timeout, suspicion, credibility', () => {
  let c = route();
  assert.equal(c.startTrial().ok,false);
  investigate(c,2);
  assert.equal(c.startTrial().endingId,'ending-3-bad');
  for (const cause of ['clock','suspicion']) {
    c = route();
    c.storyTalk('npc-lao-lai-do');
    if(cause === 'clock') c.setHoursRemaining(0); else c.setSuspicion(100);
    assert.equal(c.escapeVillage().endingId,'ending-3-bad');
  }
  c = route();
  investigate(c);
  c.chooseStory('keep');
  c.startTrial();
  for(let i=0;i<3;i++) c.submitTrialEvidence(M13);
  assert.equal(c.getTrialState().endingId,'ending-3-bad');
});

test('Pending rescue blocks trial. Failed challenge cannot change the verdict', () => {
  const c = route();
  investigate(c);
  assert.equal(c.startTrial().ok, false);
  c.chooseStory('rescue');
  win(c);
  assert.equal(c.chooseFinalePath('refuse_offer').endingId, 'ending-1-true');
  assert.equal(c.restoreCheckpoint().ok, false);
  c.applySoftFail();
  assert.equal(c.getTrialState().endingId, 'ending-1-true');
});

test('A risky approach can end the run before the trial', () => {
  const c = create();
  c.chooseStory('inspect');
  c.chooseStory('thi');
  c.setSuspicion(97);
  c.chooseStory('dinh');
  assert.equal(reload(c).getTrialState().endingId, 'ending-3-bad');
});

test('Trial clock and suspicion limits survive a reload', () => {
  for (const limit of ['hours','suspicion']) {
    const c = route();
    if (limit === 'hours') c.setHoursRemaining(0);
    else c.setSuspicion(100);
    assert.equal(c.tickSurvival(0).blackoutResult.endingId, 'ending-3-bad');
    assert.equal(reload(c).getTrialState().endingId, 'ending-3-bad');
  }
});

test('Seven films, two ledger outcomes, companion and wrongful accusations', () => {
  const all = Object.keys(MYSTERY_ENDINGS);
  assert.equal(all.length, 7);
  const scenes = all.map(id => endingScene(id, {}, 'npc-ba-ba'));
  assert.equal(new Set(scenes.map(scene => scene.title)).size, 7);
  for (const scene of scenes) {
    assert.equal(scene.cast.length, 2);
    assert.equal(scene.lines.length, 3);
    assert.ok(scene.lines.every(([speaker,line])=>speaker && line));
  }
  assert.equal(endingScene('ending-1-true',{ledger:'surrendered'}).prop,'coins');
  assert.equal(endingScene('ending-1-true',{ledger:'burned'}).prop,'fire');
  assert.equal(endingScene('ending-2-secret',{ally:'thi',metAlly:true}).cast[1],'thi-no');
  assert.equal(endingScene('ending-2-secret',{ally:'lang',metAlly:true}).cast[1],'lao-lai-do');
  assert.equal(endingScene('ending-5-xom-ngheo',{},'npc-ong-giao').cast[0],'ong-giao');
  for (const id of ['npc-lang-ky','npc-ba-hang-nuoc','npc-tu-lang','npc-ong-tu-dinh','npc-lao-lai-do']) {
    assert.equal(endingScene('ending-6-the-mang',{},id).cast[0],id.slice(4));
  }
  assert.equal(endingScene('ending-6-the-mang',{},'npc-ba-ba').cast[0],'chi');
  const baBaRebut = endingScene('trial-wrong-rebuttal', {}, 'npc-ba-ba');
  assert.deepEqual(baBaRebut.cast, ['chi', 'ba-ba']);
  assert.equal(baBaRebut.voiceLines.length, 3);
  const doiTaoRebut = endingScene('trial-wrong-rebuttal', {}, 'npc-doi-tao');
  assert.deepEqual(doiTaoRebut.cast, ['doi-tao', 'ba-kien']);
  assert.equal(doiTaoRebut.voiceLines[1][0], 'npc-doi-tao-deny');
});

test('60 seconds per village hour, stamina saved, no ticking during trial', () => {
  const c = route();
  for(let i=0; i<240; i++) c.tickSurvival(0.25,{playerStamina01:0.34});
  assert.equal(c.getSurvivalSnapshot().hoursRemaining,71);
  assert.equal(reload(c).exportRun().stamina,34);
  investigate(c);
  c.chooseStory('keep');
  c.startTrial();
  const before=c.exportRun().hoursRemaining;
  c.tickSurvival(0.25);
  assert.equal(c.exportRun().hoursRemaining,before);
});

test('A chase cannot lower suspicion or cancel capture at 100', () => {
  const c = route();
  c.setSuspicion(100);
  assert.ok(c.tickSurvival(0.1,{isSprinting:true,isInTrespassZone:true}).blackoutResult.trueGameOver);
  assert.equal(c.getTrialState().endingId,'ending-3-bad');
});

test('Escape and raid allow recovery, but a fourth capture ends the run', () => {
  const c = create();
  for (const action of ['flee','lang','dinh']) c.chooseStory(action);
  assert.equal(c.exportRun().sobriety,74);
  for(let i=0; i<3; i++) assert.equal(c.applySoftFail().trueGameOver,false);
  assert.equal(c.exportRun().suspicion,93);
  assert.equal(c.exportRun().hoursRemaining,54);
  assert.equal(reload(c).applySoftFail().endingId,'ending-3-bad');
  c.restAtKiln(6);
  assert.equal(c.exportRun().suspicion,83);
  assert.equal(c.exportRun().hoursRemaining,48);
});

test('Opening sobriety and actual lock before getting the kitchen key', () => {
  for (const path of ['dinh','tao']) {
    const c=create();
    for(const action of ['inspect','thi',path]) c.chooseStory(action);
    if(path==='tao') c.storyTalk('npc-doi-tao');
    assert.equal(c.exportRun().sobriety,74);
    if(path==='dinh') {
      assert.equal(c.discoverClue(M13,{lanternMode:2}).blockerType,'brass_key');
      assert.equal(c.eatChaoHanhAtKiln().sobriety,45);
    }
    assert.ok(c.discoverClue(M13,{lanternMode:2}).ok);
    assert.equal(c.exportRun().hoursRemaining,path==='tao'?72:71.5);
    c.discoverClue(M13,{lanternMode:2});
    assert.equal(c.exportRun().hoursRemaining,path==='tao'?72:71.5);
  }
  assert.deepEqual([25.5,26,65,85.5,86].map(getSobrietyZone),
    ['withdrawal','golden','golden','drunk','blackout']);
});

test('Free exploration allows witnesses before the crime scene without awarding evidence', () => {
  const c = create();
  assert.ok(c.storyTalk('npc-doi-tao'));
  assert.ok(c.storyTalk('npc-tu-lang'));
  c.storyTalk('npc-thi-no');
  const resumed = reload(c);
  assert.equal(resumed.storyState().route, 'tao');
  assert.equal(resumed.storyState().ally, 'lang');
  assert.equal(resumed.storyState().step, null);
  assert.deepEqual(resumed.getState().discoveredClueIds, []);
  assert.ok(resumed.discoverClue('clue-vet-mau-ao-chi', {lanternMode:2}).ok);
  assert.equal(resumed.storyState().opening, 'inspect');
  assert.deepEqual(resumed.getState().discoveredClueIds, ['clue-vet-mau-ao-chi']);
});

test('All sketches and unsolved gates have player-facing observations', async () => {
  const {describeClue, questions} = await import('../wwwroot/js/gameplay/discovery.js');
  const {MYSTERY_CLUE_LIST} = await import('../wwwroot/js/gameplay/mysteryDeductionSystem.js');
  for (const clue of MYSTERY_CLUE_LIST) {
    const note = describeClue(clue.id, false, false);
    assert.equal(note.length, 3);
    assert.doesNotMatch(note.join(' '), /\bM\d+|BẪY|Hãy /i);
  }
  for (const gate of gates) assert.ok(questions[gate.id][1].endsWith('?'));
});

test('Lockpicking at the deadline consumes the remaining time without awarding the ledger', () => {
  const c = create();
  c.setHoursRemaining(0.5);
  c.setSobriety(45);
  const result = c.discoverClue(M13);
  assert.equal(result.ended, true);
  assert.equal(result.reason, 'timeout_72h');
  assert.equal(result.suspicion, 23);
  assert.equal(c.storyState().ledger, 'unseen');
});

test('Reaching maximum suspicion does not also apply a capture penalty', () => {
  const c = create();
  c.setHoursRemaining(2);
  c.setSuspicion(100);
  const result = c.applySoftFail('suspicion_100');
  assert.equal(result.reason, 'suspicion_100');
  assert.equal(result.hoursRemaining, 2);
});

test('The ferryman offers passage once, then can give testimony after a reload', () => {
  const c = create();
  assert.ok(c.storyTalk('npc-lao-lai-do'));
  const next = reload(c);
  assert.equal(next.storyTalk('npc-lao-lai-do'), '');
  assert.equal(next.escapeVillage().endingId, 'ending-7-escape');
});

test('Witnesses react to what Chí has actually seen and to village suspicion', async () => {
  const {witnessReaction, witnessLines} = await import('../wwwroot/js/gameplay/discovery.js');
  const clues = new Set();
  assert.equal(witnessReaction('npc-ba-ba', clues, 18), null);
  clues.add(M13);
  assert.ok(witnessReaction('npc-ba-ba', clues, 18));
  assert.equal(witnessReaction('npc-thi-no', clues, 69), null);
  assert.ok(witnessReaction('npc-thi-no', clues, 70));
  for (const lines of Object.values(witnessLines)) {
    assert.ok(lines.length);
    assert.doesNotMatch(lines.join(' '), /\bM\d+|\[E\]|\d+%/);
  }
});

const keeper = 'npc-ong-tu-dinh', blade = 'clue-vet-dao-nguc', rack = 'clue-vo-dao-hau-cung';
function questionKeeper() {
  const c = create();
  c.recordWitnessTalk(keeper);
  for (const clue of [blade, rack]) assert.ok(c.discoverClue(clue).ok);
  return c;
}
test('Incomplete challenges do not score. A confession does not clear a suspect or award extra clues', () => {
  const c = questionKeeper();
  const before = c.exportRun();
  for (const args of [[blade], [blade,blade,1], [blade,M13,1], [blade,rack,null]]) {
    assert.equal(c.presentEvidenceToNpc(keeper,...args).ok,false);
    assert.deepEqual(c.exportRun(),before);
  }
  assert.ok(c.presentEvidenceToNpc(keeper,rack,blade,1).busted);
  assert.equal(c.getState().suspectStamps[keeper],'suspect');
  assert.deepEqual(c.exportRun().discoveredClueIds,before.discoveredClueIds);
  const success = c.exportRun();
  assert.equal(c.presentEvidenceToNpc(keeper,blade,rack,1).ok,false);
  assert.deepEqual(c.exportRun(),success);
});

test('Wrong topic blocks repeat guesses through reload. New witness, discovery or six hours restores access', () => {
  const c = questionKeeper();
  assert.equal(c.presentEvidenceToNpc(keeper,blade,rack,0).ok,false);
  assert.equal(c.exportRun().suspicion,30);
  const retry = reload(c);
  retry.recordWitnessTalk(keeper);
  assert.equal(retry.presentEvidenceToNpc(keeper,blade,rack,1).ok,false);
  assert.deepEqual(retry.exportRun(),c.exportRun());
  retry.recordWitnessTalk('npc-ong-giao');
  assert.ok(retry.presentEvidenceToNpc(keeper,blade,rack,1).busted);
  const later = reload(c);
  later.setHoursRemaining(66.1);
  assert.ok(later.witnessChallenge(keeper).blocked);
  later.setHoursRemaining(66);
  assert.equal(later.witnessChallenge(keeper).blocked,false);
  assert.ok(c.discoverClue('clue-vet-mau-ao-chi',{lanternMode:2}).ok);
  assert.equal(c.witnessChallenge(keeper).blocked,false);
});

test('Legacy save and suspicion limit during a challenge', () => {
  const saved = questionKeeper().exportRun();
  delete saved.refusals;
  const c = create();
  c.restoreRun(saved);
  assert.equal(c.witnessChallenge(keeper).blocked,false);
  c.setSuspicion(88);
  assert.equal(c.presentEvidenceToNpc(keeper,blade,rack,2).endingId,'ending-3-bad');
});

test('Every witness has an attainable challenge and unwashed thread cannot prove a match', async () => {
  const {witnessTopics, supportsChallenge} = await import('../wwwroot/js/gameplay/witnessChallenges.js');
  const {MYSTERY_SUSPECTS, MYSTERY_CLUE_LIST} = await import('../wwwroot/js/gameplay/mysteryDeductionSystem.js');
  const washed = new Set(['wash_silk_thread']);
  for (const {id} of MYSTERY_SUSPECTS) {
    const topics = witnessTopics(id);
    assert.equal(topics.length,3);
    assert.ok(topics.some((_,i) => MYSTERY_CLUE_LIST.some(a => MYSTERY_CLUE_LIST.some(b =>
      a.id !== b.id && supportsChallenge(id,i,a.id,b.id,washed)))),id);
  }
  const thread = 'clue-chi-to-hoa-hien';
  assert.ok(!supportsChallenge('npc-ba-ba',2,thread,M13,new Set()));
  assert.ok(supportsChallenge('npc-ba-ba',2,thread,M13,washed));
});
