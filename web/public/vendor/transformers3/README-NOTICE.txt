@huggingface/transformers 3.7.0 — browser ESM build
=====================================================

Files in this directory
-----------------------
transformers.min.js  869,887 bytes  (identical to dist/transformers.min.js in the npm package)
LICENSE              11,358 bytes   Apache License 2.0, full text
README-NOTICE.txt    this notice

Source / upstream
-----------------
npm package : @huggingface/transformers@3.7.0
              https://www.npmjs.com/package/@huggingface/transformers/v/3.7.0
Upstream    : https://github.com/huggingface/transformers.js
License     : Apache License 2.0 (SPDX: Apache-2.0)
              https://www.apache.org/licenses/LICENSE-2.0

SHA-256
-------
3a8a06da5f68b966644ab8dc185c8ff3d7f5c52370339fbe31e337c97956279e  transformers.min.js
cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30  LICENSE

How NexTools uses it
--------------------
web/public/tools-x/matting.js lazily imports this file only after the user clicks
"开始抠图" (start matting), then runs the background-removal pipeline with the
MODNet model. The script is loaded from this same-origin path; it is not modified.

Runtime is deliberately offline:
  env.allowLocalModels  = true
  env.allowRemoteModels = false
  env.localModelPath    = '/vendor/models/'
  env.backends.onnx.wasm.wasmPaths = '/vendor/onnx3/'
  env.backends.onnx.wasm.numThreads = 1

The matching ONNX Runtime Web files (ort-wasm-simd-threaded.jsep.wasm / .mjs,
MIT) live in ../onnx3/. The model lives in ../models/modnet/; its licence is
recorded in ../models/modnet/MODEL-LICENSE.txt.

Do not replace this file with a CDN import: the portal must not make external
requests at runtime.
