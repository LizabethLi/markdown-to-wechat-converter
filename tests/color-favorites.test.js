const test = require('node:test');
const assert = require('node:assert/strict');
const ui = require('../js/ui-controller.js');

test('favorite colors normalize equivalent hex formats without losing transparency', () => {
    assert.equal(ui.normalizeFavoriteColor('#AB4'), '#aabb44');
    assert.equal(ui.normalizeFavoriteColor('#AABB44FF'), '#aabb44');
    assert.equal(ui.normalizeFavoriteColor('#33669980'), '#33669980');
    for (const value of [null, {}, 123, 'red', '#ab', '#abcd', 'url(example)', '#ffffff;text']) {
        assert.equal(ui.normalizeFavoriteColor(value), null);
    }
});

test('saved favorites recover from malformed storage and discard duplicates and invalid values', () => {
    const originalStorage = global.localStorage;
    try {
        for (const [raw, expected] of [
            ['["#ab4","#AABB44","#aabb44ff",null,"oops","#33669980"]', ['#aabb44','#33669980']],
            ['not json', []], ['{}', []], ['null', []]
        ]) {
            global.localStorage = {getItem:()=>raw};
            ui.loadFavoriteColors();
            assert.deepEqual(ui.favoriteColors, expected);
        }
        global.localStorage = {getItem:()=>{throw new Error('storage disabled');}};
        ui.loadFavoriteColors();
        assert.deepEqual(ui.favoriteColors, []);
    } finally { global.localStorage = originalStorage; }
});

test('a favorite toggles independently of the active color and survives failed persistence in memory', () => {
    const originalStorage = global.localStorage;
    const originalDocument = global.document;
    const status = {textContent:''};
    const saved = new Map();
    global.document = {getElementById:id=>id === 'favoriteColorStatus' ? status : null};
    global.localStorage = {setItem:(key,value)=>saved.set(key,value)};
    ui.favoriteColors = [];
    ui.currentTheme = 'custom';
    ui.customColor = '#ab4';
    try {
        ui.toggleFavoriteColor();
        assert.deepEqual(JSON.parse(saved.get('wechat-converter-favorite-colors')), ['#aabb44']);
        assert.equal(ui.customColor, '#ab4');
        ui.toggleFavoriteColor();
        assert.deepEqual(ui.favoriteColors, []);
        assert.equal(ui.customColor, '#ab4');
        global.localStorage.setItem = () => {throw new Error('quota');};
        ui.toggleFavoriteColor();
        assert.deepEqual(ui.favoriteColors, ['#aabb44']);
        assert.match(status.textContent, /无法保存/);
    } finally {
        global.localStorage = originalStorage;
        global.document = originalDocument;
    }
});
