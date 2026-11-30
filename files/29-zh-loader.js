/* 29-zh-loader.js — loaded first, and only by the Chinese pages. The
   dictionaries that follow it (29-zh-tutorial.js, 29-zh-sandbox.js) each call
   L10N.add() with a plain object of English -> Chinese strings. The scripts
   that render UI read global.L10N.strings through their own t(). */
(function (global) {
  'use strict';
  var L = global.L10N = global.L10N || { strings: {} };
  L.add = function (dict) {
    for (var k in dict) if (Object.prototype.hasOwnProperty.call(dict, k)) L.strings[k] = dict[k];
  };
})(window);
