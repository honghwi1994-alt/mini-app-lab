/* v1.1 자동 테스트 로더 — 저장소 안의 프로토타입 스크립트를 DOM 없이 그대로 로드 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.resolve(__dirname, '../pinball-roguelike-v1') + path.sep;
['physics.js', 'collision.js', 'effects.js', 'synergy.js', 'rewards.js', 'game.js'].forEach(f =>
  vm.runInThisContext(fs.readFileSync(DIR + f, 'utf8'), { filename: f }));
module.exports = {
  P: globalThis.PinballPhysics, C: globalThis.PinballCollision, E: globalThis.PinballEffects,
  S: globalThis.PinballSynergy, R: globalThis.PinballRewards, G: globalThis.PinballGame, DIR
};
