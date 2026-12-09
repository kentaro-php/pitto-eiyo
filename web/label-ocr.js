/* 栄養成分表示の端末内読み取り（Tesseract.js 5.1.1 / Apache-2.0、日本語は tessdata fast）
 * サーバーの Claude / Gemini が使えないとき（API キー無効など）に、写真の文字から 5 項目を埋める。
 * 言語データと WASM は初回の読み取り時だけ取得する。 */
window.PittoLabelOcr = (function () {
  'use strict';
  var scriptPromise = null;
  var workerPromise = null;

  function asset(rel) { return new URL(rel, document.baseURI).href; }

  function loadLib() {
    if (window.Tesseract && window.Tesseract.createWorker) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = asset('vendor/tesseract/tesseract.min.js');
      s.onload = function () { resolve(); };
      s.onerror = function () {
        scriptPromise = null;
        reject(new Error('読み取りライブラリを取得できませんでした'));
      };
      document.head.appendChild(s);
    });
    return scriptPromise;
  }

  function getWorker(onProgress) {
    if (workerPromise) return workerPromise;
    workerPromise = loadLib().then(function () {
      return window.Tesseract.createWorker('jpn', 1, {
        workerPath: asset('vendor/tesseract/worker.min.js'),
        corePath: asset('vendor/tesseract/tesseract-core-simd-lstm.wasm.js'),
        langPath: asset('vendor/tesseract'),
        gzip: true,
        workerBlobURL: false,
        cacheMethod: 'write',
        logger: function (m) { if (onProgress) onProgress(m); }
      });
    }).then(function (worker) {
      return worker.setParameters({ user_defined_dpi: '300' }).then(function () { return worker; });
    }).catch(function (e) {
      workerPromise = null;
      throw e;
    });
    return workerPromise;
  }

  /** 画像 File / Blob → { text, result }。result は PittoLogic.parseNutritionLabel */
  async function parseFile(file, onProgress) {
    var worker = await getWorker(onProgress);
    var rec = await worker.recognize(file, {}, {
      text: true, blocks: false, hocr: false, tsv: false, box: false, unlv: false, osd: false, pdf: false
    });
    var text = rec && rec.data && rec.data.text ? rec.data.text : '';
    var result = window.PittoLogic.parseNutritionLabel(text);
    if (result && result.filled > 0) {
      result.notes = (result.notes ? result.notes + ' ' : '') + '端末で読み取りました。パッケージと違う数字は直してください。';
    }
    return { text: text, result: result };
  }

  return { parseFile: parseFile };
})();
