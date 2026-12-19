'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { stopYoutubeChat } = require('../features/canales/youtube/stop-chat');

test('un error de youtube-chat despues de detenerlo no lanza', () => {
  const chat = Object.assign(new EventEmitter(), { stop() {} });
  stopYoutubeChat(chat);
  assert.doesNotThrow(() => chat.emit('error', new Error('503')));
});
