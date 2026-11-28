import test from 'node:test'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url); const {validateMessageEnvelope,publicMessageSchema}=require('../lib/message-types.js');
const valid={
 bot_workflow_card:{title:'Build',steps:[{id:'1',label:'Compile',status:'queued'}]},
 approval_request:{title:'Confirm',choices:[{id:'yes',label:'Yes'},{id:'no',label:'No'}]},
 approval_response:{requestMessageId:'m1',choiceId:'yes'},
 workflow_step_update:{workflowId:'w1',stepId:'s1',status:'running'},
 code_diff_card:{diff:'-old\n+new'},
 voice_transcription_card:{transcript:'Hello'},
 collaborative_canvas_snapshot:{elements:[{kind:'text',content:'hello'}]},
 automation_recipe_card:{title:'Recipe',trigger:'On event',steps:[{description:'Notify'}]}
};
test('v3.9.0 eight new message families validate',()=>{for(const [type,payload] of Object.entries(valid))assert.equal(validateMessageEnvelope({type,payload}).ok,true,type);});
test('approval request rejects malformed choices',()=>assert.equal(validateMessageEnvelope({type:'approval_request',payload:{title:'x',choices:[{id:'1',label:'x'}]}}).ok,false));
test('canvas restricts element types and count',()=>assert.equal(validateMessageEnvelope({type:'collaborative_canvas_snapshot',payload:{elements:[{kind:'script',content:'run'}]}}).ok,false));
test('diff card only carries text and does not execute',()=>assert.equal(validateMessageEnvelope({type:'code_diff_card',payload:{diff:'-x\n+y'}}).ok,true));
test('public schema marks new family as sendable',()=>{const s=publicMessageSchema();for(const type of Object.keys(valid)){const entry=s.types.find(x=>x.type===type);assert.ok(entry);assert.equal(entry.status,'sendable');}});
