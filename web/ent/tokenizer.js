import { encode as o200k } from 'gpt-tokenizer/encoding/o200k_base';
import { encode as cl100k } from 'gpt-tokenizer/encoding/cl100k_base';
import { encode as r50k } from 'gpt-tokenizer/encoding/r50k_base';
window.NexTokenizer = { o200k, cl100k, r50k };
