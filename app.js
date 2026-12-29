/* Meeting Notes to Action-Plan Converter — CreatorLab Tools (App #28, $15)
   Pure HTML/CSS/JS. Demo mode (EN+BN) + BYOK Gemini/OpenAI. Key in localStorage only.
   Checks: (1) Live AI / Demo badge, (2) Gemini gemini-2.5-flash fallback gemini-1.5-flash
   + OpenAI gpt-4o-mini with friendly error + demo fallback, (3) any language with own key,
   (4) README 3-step setup. Calculated numbers / user facts are never invented by AI. */
const STORAGE_KEY="meeting-notes-converter-settings";
const APP_TITLE="Meeting Notes to Action-Plan Converter";
const HONEST_NOTE="Owners, deadlines and decisions are taken only from your notes; missing items are placeholders. Always verify the action plan with attendees before treating it as final.";
const DOWNLOAD_NAME="meeting-action-plan.txt";
const FIELD_IDS=["notes", "attendees", "project", "deadlineContext", "language", "tone"];
const NUM_FIELDS=[];

"use strict";
const $=(id)=>(typeof document!=="undefined"?document.getElementById(id):null);
const els={form:$("generatorForm"),generateBtn:$("generateBtn"),status:$("status"),errorBanner:$("errorBanner"),
resultsSection:$("resultsSection"),results:$("results"),resultsMeta:$("resultsMeta"),regenerate:$("regenerate"),
copyAll:$("copyAll"),downloadTxt:$("downloadTxt"),modeBadge:$("modeBadge"),modeBadge2:$("modeBadge2"),
openSettings:$("openSettings"),closeSettings:$("closeSettings"),modal:$("settingsModal"),provider:$("provider"),
apiKey:$("apiKey"),model:$("model"),modelHint:$("modelHint"),toggleKey:$("toggleKey"),clearKey:$("clearKey"),
saveSettings:$("saveSettings"),settingsStatus:$("settingsStatus"),toast:$("toast")};
const DEFAULT_MODELS={gemini:"gemini-2.5-flash",openai:"gpt-4o-mini"};
const GEMINI_FALLBACK_MODEL="gemini-1.5-flash";
let lastPack=null,lastInput=null,variation=0;
function loadSettings(){try{const s=JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}");
 return{provider:s.provider==="openai"?"openai":"gemini",apiKey:s.apiKey||"",model:s.model||""};}
 catch{return{provider:"gemini",apiKey:"",model:""};}}
function settingsFromForm(){const provider=els.provider.value==="openai"?"openai":"gemini";
 return{provider,apiKey:els.apiKey.value.trim(),model:els.model.value.trim()||DEFAULT_MODELS[provider]};}
function modeBadgeText(s){return s&&s.apiKey?`🟢 Live AI Active (${s.provider==="openai"?"OpenAI":"Gemini"})`:"🟡 Free Demo Mode";}
function refreshModeBadge(){const s=loadSettings(),t=modeBadgeText(s);
 for(const b of[els.modeBadge,els.modeBadge2]){if(!b)continue;b.textContent=t;
 b.classList.toggle("badge-live",!!s.apiKey);b.classList.toggle("badge-demo",!s.apiKey);}}
function openSettings(){const s=loadSettings();els.provider.value=s.provider;els.apiKey.value=s.apiKey;
 els.model.value=s.model||DEFAULT_MODELS[s.provider];updateModelHint(false);
 els.modal.classList.remove("hidden");els.apiKey.focus();}
function closeSettings(){els.modal.classList.add("hidden");els.openSettings.focus();}
function updateModelHint(reset=true){const p=els.provider.value==="openai"?"openai":"gemini";
 if(reset&&(!els.model.value.trim()||Object.values(DEFAULT_MODELS).includes(els.model.value.trim())||els.model.value.trim()===GEMINI_FALLBACK_MODEL))els.model.value=DEFAULT_MODELS[p];
 els.modelHint.textContent=p==="gemini"?`Default: ${DEFAULT_MODELS.gemini} (falls back to ${GEMINI_FALLBACK_MODEL} if unavailable). Change only if your provider account uses a different model.`:`Default: ${DEFAULT_MODELS.openai}. Change only if your provider account uses a different model.`;}
function showToast(m){els.toast.textContent=m;els.toast.classList.remove("hidden");setTimeout(()=>els.toast.classList.add("hidden"),2200);}
async function copyText(text,message="Copied to clipboard"){try{await navigator.clipboard.writeText(text);showToast(message);}
 catch{const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();showToast(message);}}
function clean(t){return String(t||"").trim().replace(/\s+/g," ");}
function cleanLines(t){return String(t||"").split(/[\n,;]+/).map(x=>x.replace(/^[-•*\d.)\s]+/,"").trim()).filter(Boolean);}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function parseNumber(v){if(v===null||v===undefined)return 0;
 const s=String(v).trim().toLowerCase().replace(/,/g,"").replace(/[$€£৳₹₱]/g,"");
 const m=s.match(/^([\d.]+)\s*([kmb])?/);if(!m)return 0;
 const mult=m[2]==="k"?1e3:m[2]==="m"?1e6:m[2]==="b"?1e9:1;const n=parseFloat(m[1])*mult;
 return Number.isFinite(n)?n:0;}
const CURRENCIES={USD:"$",EUR:"€",GBP:"£",BDT:"৳",INR:"₹",AUD:"A$",CAD:"C$",AED:"AED ",PKR:"Rs ",PHP:"₱"};
function money(n,currency="USD"){const sym=CURRENCIES[currency]||`${currency} `;
 const r=Math.abs(n)<100&&n%1!==0?Math.round(n*100)/100:Math.round(n);
 return`${sym}${r.toLocaleString("en-US",{maximumFractionDigits:2})}`;}
function roundNice(n){if(n<=0)return 0;if(n<20)return Math.max(1,Math.round(n));if(n<100)return Math.round(n/5)*5;
 if(n<1000)return Math.round(n/10)*10;if(n<10000)return Math.round(n/50)*50;
 if(n<100000)return Math.round(n/100)*100;return Math.round(n/500)*500;}
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const bnOf=(input)=>input.language==="Bangla";

/* Meeting Notes to Action-Plan Converter — demo parses locally; owners and
   deadlines are taken only from the notes (placeholders when absent). */
function validateInput(input){
 if(clean(input.notes).length<20)return["Please paste your meeting notes (at least a few lines).","notes"];
 return null;}
function parseNotes(input){
 const attendees=cleanLines(input.attendees);
 const rawLines=String(input.notes||"").split(/\n+/).map(x=>x.trim()).filter(Boolean);
 const lines=rawLines.length>1?rawLines:String(input.notes||"").split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(Boolean);
 const decisionRe=/(?:\b(?:decided|decision|agreed|approved|approve|confirmed|will go with|final)\b|সিদ্ধান্ত|ঠিক হলো|অনুমোদন)/i;
 const actionRe=/(?:\b(?:todo|to do|action|task|assign|will|please|send|prepare|create|finish|review|update|check|follow up)\b|করবে|পাঠাবে|তৈরি|শেষ করবে)/i;
 const dateRe=/\b(by\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|eod|end of day|\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?|\d{4}-\d{2}-\d{2}|jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|jun(e)?|jul(y)?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\b[^,.;]*/i;
 const findOwner=(line)=>{
  const at=line.match(/@([A-Za-z][\w-]*)/);if(at)return at[1];
  for(const a of attendees){const first=a.split(/\s+/)[0];if(!first)continue;
   if(/[^\x00-\x7F]/.test(first)){if(line.includes(first))return a;}
   else if(new RegExp(`\\b${first.replace(/[.*+?^${"{}"}()|[\]\\]/g,"\\$&")}\\b`,"i").test(line))return a;}
  const m=line.match(/^([A-Z][a-z]+)\s+(will|to|should|needs?)/);return m?m[1]:"";};
 const decisions=[],actions=[];
 for(const line of lines){
  const cleanLine=line.replace(/^[-•*\d.)\s]+/,"").trim();if(!cleanLine)continue;
  if(decisionRe.test(cleanLine))decisions.push(cleanLine);
  else if(actionRe.test(cleanLine)){
   const dm=cleanLine.match(dateRe);
   actions.push({task:cleanLine,owner:findOwner(cleanLine),
    deadline:dm?clean(dm[0].replace(/^by\s+/i,"")):""});
  }
 }
 return{attendees,lines,decisions,actions};
}
function demoResult(input){
 const bn=bnOf(input),p=parseNotes(input);
 const project=clean(input.project)||(bn?"প্রজেক্ট":"the project");
 const deadlineCtx=clean(input.deadlineContext);
 const summaryLines=p.lines.slice(0,5).map(l=>`• ${l.replace(/^[-•*\d.)\s]+/,"")}`);
 const summaryText=(bn?`${project} নিয়ে মিটিংয়ের সারসংক্ষেপ:`:`Summary of the ${project} meeting:`)
  +"\n"+summaryLines.join("\n")
  +(p.attendees.length?`\n\n${bn?"উপস্থিত":"Attendees"}: ${p.attendees.join(", ")}`:"")
  +(deadlineCtx?`\n${bn?"ডেডলাইন প্রসঙ্গ":"Deadline context"}: ${deadlineCtx}`:"");
 const decisionsText=p.decisions.length?p.decisions.map((d,i)=>`${i+1}. ${d}`).join("\n")
  :(bn?"[নোটে স্পষ্ট সিদ্ধান্ত পাওয়া যায়নি — সিদ্ধান্তগুলো এখানে যোগ করুন]":"[No clear decisions found in the notes — add the decisions here]");
 const actionRows=p.actions.length?p.actions.map((a,i)=>
   `${i+1}. ${a.task} | ${bn?"দায়িত্ব":"Owner"}: ${a.owner||(bn?"[দায়িত্ব নির্ধারণ করুন]":"[assign owner]")} | ${bn?"ডেডলাইন":"Deadline"}: ${a.deadline||deadlineCtx||(bn?"[তারিখ বসান]":"[set date]")}`).join("\n")
  :(bn?"[নোটে স্পষ্ট অ্যাকশন আইটেম পাওয়া যায়নি — কাজ, দায়িত্ব ও তারিখ যোগ করুন]":"[No clear action items found in the notes — add task, owner and date]");
 const email=bn
  ?`বিষয়: ${project} — মিটিং সারসংক্ষেপ ও অ্যাকশন প্ল্যান\n\nহ্যালো সবাই,\n\nআজকের মিটিংয়ের জন্য ধন্যবাদ। সারসংক্ষেপ:\n${summaryLines.join("\n")}\n\nসিদ্ধান্ত:\n${decisionsText}\n\nঅ্যাকশন আইটেম:\n${actionRows}\n\nকোনো কিছু ভুল বা বাদ পড়লে জানাবেন। সবাই নিজের কাজের আপডেট সময়মতো দিলে আমরা ট্র্যাকে থাকব।\n\nশুভেচ্ছা`
  :`Subject: ${project} — meeting summary and action plan\n\nHi everyone,\n\nThanks for today's meeting. Summary:\n${summaryLines.join("\n")}\n\nDecisions:\n${decisionsText}\n\nAction items:\n${actionRows}\n\nPlease flag anything wrong or missing. If everyone updates on their items on time, we stay on track.\n\nBest regards`;
 const ownersSet=new Set(p.actions.map(a=>a.owner).filter(Boolean));
 const summary=bn
  ?`${project}: ${p.decisions.length}টি সিদ্ধান্ত ও ${p.actions.length}টি অ্যাকশন আইটেম পাওয়া গেছে। দায়িত্ব/তারিখ নোটে না থাকলে প্লেসহোল্ডার দেওয়া হয়েছে — বানানো হয়নি।`
  :`${project}: found ${p.decisions.length} decision(s) and ${p.actions.length} action item(s). Owners/dates not in the notes are placeholders — nothing was invented.`;
 return{parsed:p,heroValue:`${p.actions.length} ${bn?"অ্যাকশন আইটেম":"action items"}`,
  heroLabel:bn?"অ্যাকশন প্ল্যান তৈরি":"Action plan ready",summary,
  boxes:[
   {label:bn?"সিদ্ধান্ত":"Decisions",value:String(p.decisions.length),small:project},
   {label:bn?"অ্যাকশন আইটেম":"Action items",value:String(p.actions.length),small:deadlineCtx||""},
   {label:bn?"দায়িত্বপ্রাপ্ত":"Owners named",value:String(ownersSet.size),small:p.attendees.join(", ")},
   {label:bn?"তারিখসহ কাজ":"Items with dates",value:`${p.actions.filter(a=>a.deadline).length}/${p.actions.length}`,small:bn?"নোট থেকে":"from notes"}],
  cards:[
   {title:bn?"মিটিং সারসংক্ষেপ":"Meeting summary",sub:bn?"মূল পয়েন্ট":"Key points",body:summaryText},
   {title:bn?"সিদ্ধান্তসমূহ":"Decisions",sub:bn?"যা ঠিক হয়েছে":"What was agreed",body:decisionsText},
   {title:bn?"অ্যাকশন আইটেম (দায়িত্ব / ডেডলাইন)":"Action items (owner / deadline)",sub:bn?"কে, কী, কবে":"Who does what, by when",body:actionRows},
   {title:bn?"ফলো-আপ ইমেইল":"Follow-up email",sub:bn?"সবাইকে পাঠান":"Send to everyone",body:email}],
  checks:[
   {ok:p.decisions.length>0,label:bn?"সিদ্ধান্ত আলাদা করা হয়েছে":"Decisions identified"},
   {ok:p.actions.length>0,label:bn?"অ্যাকশন আইটেম পাওয়া গেছে":"Action items found"},
   {ok:p.actions.length>0&&p.actions.every(a=>a.owner),label:bn?"প্রতিটি কাজের দায়িত্ব আছে":"Every item has an owner"},
   {ok:p.actions.length>0&&p.actions.every(a=>a.deadline||deadlineCtx),label:bn?"প্রতিটি কাজের ডেডলাইন আছে":"Every item has a deadline"},
   {ok:p.attendees.length>0,label:bn?"উপস্থিতদের নাম আছে":"Attendees listed"},
   {ok:!!deadlineCtx,label:bn?"ডেডলাইন প্রসঙ্গ দেওয়া আছে":"Deadline context given"}],
  nextStep:bn?"পরের ধাপ: প্লেসহোল্ডার দায়িত্ব/তারিখ পূরণ করে ফলো-আপ ইমেইলটি আজই পাঠান।"
   :"Next step: fill any placeholder owners/dates, then send the follow-up email today."};
}
function buildPrompt(input){
 return `You convert messy meeting notes into a clear action plan. Write in ${input.language}, ${input.tone} tone.
STRICT RULE: use ONLY facts in the notes. Never invent owners, deadlines, decisions or attendees — use [assign owner] / [set date] placeholders where missing.
Project: ${input.project||"(not given)"} | Attendees: ${input.attendees||"(not given)"} | Deadline context: ${input.deadlineContext||"(not given)"}
Notes:\n${input.notes}
Return ONLY valid JSON (no fences): {"summary":"2 sentences: decisions + action count","cards":[{"body":"meeting summary bullets"},{"body":"numbered decisions"},{"body":"action items, one per line: task | Owner: name or [assign owner] | Deadline: date or [set date]"},{"body":"follow-up email with subject"}],"nextStep":"one concrete next step"}
Line breaks as \\n. Write everything in ${input.language}.`;
}

const SAMPLES=[
 {
  "notes": "Decided: launch the new landing page before the blog redesign.\nAgreed on the Pro package pricing for the client quote.\nSarah will send final copy by Friday.\nMarcus to review the pricing page tomorrow.\nTODO: Priya prepare the launch checklist by Monday.\nBudget approved for the stock photo subscription.\nAlex will update the homepage banner next week.",
  "attendees": "Sarah, Marcus, Priya, Alex",
  "project": "Website relaunch",
  "deadlineContext": "Launch target: end of next week",
  "language": "English",
  "tone": "Friendly & professional"
 },
 {
  "notes": "Client approved the new logo direction.\nDecided: two revision rounds included, extra rounds billed hourly.\nNadia will export final files by Wednesday.\nPlease send the invoice draft tomorrow.\nTeam to prepare social media kit by next week.",
  "attendees": "Nadia, Tom",
  "project": "Brand identity delivery",
  "deadlineContext": "Final delivery this month",
  "language": "English",
  "tone": "Confident & direct"
 },
 {
  "notes": "সিদ্ধান্ত: নতুন ল্যান্ডিং পেজ আগে লঞ্চ হবে।\nরফিক শুক্রবারের মধ্যে ফাইনাল কপি পাঠাবে।\nতানিয়া প্রাইসিং পেজ রিভিউ করবে।\nবাজেট অনুমোদন হয়েছে স্টক ফটোর জন্য।",
  "attendees": "রফিক, তানিয়া",
  "project": "ওয়েবসাইট রিলঞ্চ",
  "deadlineContext": "আগামী সপ্তাহের শেষে লঞ্চ",
  "language": "Bangla",
  "tone": "Friendly & professional"
 }
];

function parseAIJson(text){const c=String(text||"").replace(/```json|```/g,"").trim();
 const s=c.indexOf("{"),e=c.lastIndexOf("}");if(s<0||e<=s)throw new Error("AI returned no JSON");
 return JSON.parse(c.slice(s,e+1));}
function normalizeAIPack(obj,input){const fb=demoResult(input);
 const cards=fb.cards.map((card,i)=>{const ai=Array.isArray(obj?.cards)?obj.cards[i]:null;
  const body=ai&&typeof ai==="object"?String(ai.body||"").trim():"";
  return{title:card.title,sub:card.sub,body:body||card.body};});
 return{...fb,summary:clean(obj?.summary)||fb.summary,cards,nextStep:clean(obj?.nextStep)||fb.nextStep};}
function friendlyError(err){const msg=String(err?.message||err||"");let d="network or provider error";
 if(/\b(400|401|403)\b|api key|invalid|permission|unauthorized/i.test(msg))d="the API key was rejected";
 else if(/\b429\b|quota|rate limit/i.test(msg))d="provider quota / rate limit reached";
 else if(/\b404\b|not found|model/i.test(msg))d="the selected model was not found for this key";
 else if(/failed to fetch|network/i.test(msg))d="network error — check your connection";
 return`API Key error: Please check your key in Settings or clear it to use Demo Mode. (${d}) Showing the demo result instead.`;}
async function fetchGemini(model,apiKey,prompt){
 const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
 {method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.7}})});
 if(!res.ok)throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0,200)}`);
 const data=await res.json();
 return data?.candidates?.[0]?.content?.parts?.map(x=>x.text||"").join("")||"";}
async function callAI(input,settings){const prompt=buildPrompt(input);
 const model=settings.model||DEFAULT_MODELS[settings.provider];let text="";
 if(settings.provider==="gemini"){try{text=await fetchGemini(model,settings.apiKey,prompt);}
  catch(err){if(model===DEFAULT_MODELS.gemini&&/\b(400|404)\b|not found|model/i.test(String(err?.message||err)))
   text=await fetchGemini(GEMINI_FALLBACK_MODEL,settings.apiKey,prompt);else throw err;}}
 else{const res=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",
  headers:{"Content-Type":"application/json",Authorization:`Bearer ${settings.apiKey}`},
  body:JSON.stringify({model,messages:[{role:"user",content:prompt}],temperature:0.7})});
  if(!res.ok)throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0,200)}`);
  const data=await res.json();text=data?.choices?.[0]?.message?.content||"";}
 if(!clean(text))throw new Error("AI returned an empty response");
 return normalizeAIPack(parseAIJson(text),input);}
function packToText(pack,input){return[APP_TITLE.toUpperCase(),pack.heroLabel+": "+pack.heroValue,"",
 "SUMMARY",pack.summary,"",...pack.boxes.map(b=>`- ${b.label}: ${b.value}${b.small?" ("+b.small+")":""}`),"",
 ...pack.cards.flatMap(c=>[c.title.toUpperCase(),c.body,""]),
 "CHECK",...pack.checks.map(c=>`${c.ok?"✓":"△"} ${c.label}`),"",pack.nextStep,"",HONEST_NOTE].join("\n");}
function packCard(card){return`<article class="pack-card"><div class="pack-head"><div><h3>${escapeHtml(card.title)}</h3><p>${escapeHtml(card.sub)}</p></div><button class="btn btn-ghost copy-block" type="button" data-copy="${escapeHtml(card.body)}">Copy</button></div><pre class="pack-body">${escapeHtml(card.body)}</pre></article>`;}
function render(pack,input){els.results.innerHTML=[
 `<article class="rate-hero"><div class="range">${escapeHtml(pack.heroValue)}</div><p><strong>${escapeHtml(pack.heroLabel)}</strong></p><p>${escapeHtml(pack.summary)}</p></article>`,
 `<div class="rate-grid">${pack.boxes.map(b=>`<div class="rate-box"><span>${escapeHtml(b.label)}</span><strong>${escapeHtml(b.value)}</strong><small>${escapeHtml(b.small||"")}</small></div>`).join("")}</div>`,
 ...pack.cards.map(packCard),
 `<article class="pack-card"><div class="pack-head"><div><h3>${bnOf(input)?"চেক":"Check"}</h3><p>${pack.checks.filter(c=>c.ok).length}/${pack.checks.length}</p></div></div><ul class="check-list">${pack.checks.map(c=>`<li class="${c.ok?"ok":"warn"}">${c.ok?"✓":"△"} ${escapeHtml(c.label)}</li>`).join("")}</ul><p class="delivery">${escapeHtml(pack.nextStep)}</p></article>`
 ].join("");els.resultsSection.classList.remove("hidden");}
function readInput(){const input={};for(const id of FIELD_IDS){input[id]=$(id)?$(id).value.trim():"";
 if(NUM_FIELDS.includes(id))input[id+"Num"]=parseNumber(input[id]);}return input;}
async function generate(){const input=readInput();
 els.errorBanner.classList.add("hidden");els.errorBanner.textContent="";
 const problem=validateInput(input);
 if(problem){els.status.textContent=problem[0];const f=$(problem[1]);if(f)f.focus();return;}
 lastInput=input;const settings=loadSettings();els.generateBtn.disabled=true;
 try{if(settings.apiKey){
   els.status.textContent=`🟢 Live AI Active (${settings.provider==="openai"?"OpenAI":"Gemini"}) — generating in ${input.language}…`;
   try{lastPack=await callAI(input,settings);
    els.status.textContent="Done — AI result generated. Calculated numbers / your facts stay as entered; AI wrote the wording.";}
   catch(err){lastPack=demoResult(input);const f=friendlyError(err);
    els.errorBanner.textContent=f;els.errorBanner.classList.remove("hidden");els.status.textContent=f;}}
  else{lastPack=demoResult(input);
   els.status.textContent=(input.language==="Bangla"||input.language==="English")
    ?"Done — demo result generated. Add your API key in Settings for Live AI in any language."
    :`Done — demo mode supports English + Bangla, so this result is in English. Add your Gemini/OpenAI key in Settings for ${input.language}.`;}
  render(lastPack,input);els.resultsSection.scrollIntoView({behavior:"smooth",block:"start"});
 }finally{els.generateBtn.disabled=false;}}
function applySample(i){const s=SAMPLES[i];if(!s)return;
 for(const[id,value]of Object.entries(s)){const el=$(id);if(el)el.value=value;}
 variation=0;generate();}
if(typeof document!=="undefined"&&els.form){
 els.form.addEventListener("submit",e=>{e.preventDefault();variation=0;generate();});
 els.regenerate.addEventListener("click",()=>{variation+=1;generate();});
 els.copyAll.addEventListener("click",()=>{if(lastPack)copyText(packToText(lastPack,lastInput),"Full report copied");});
 els.downloadTxt.addEventListener("click",()=>{if(!lastPack)return;
  const blob=new Blob([packToText(lastPack,lastInput)],{type:"text/plain"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);
  a.download=DOWNLOAD_NAME;a.click();URL.revokeObjectURL(a.href);});
 els.results.addEventListener("click",e=>{const btn=e.target.closest(".copy-block");
  if(btn)copyText(btn.dataset.copy||"");});
 document.querySelectorAll(".chip").forEach(chip=>chip.addEventListener("click",()=>applySample(Number(chip.dataset.sample))));
 els.openSettings.addEventListener("click",openSettings);
 els.closeSettings.addEventListener("click",closeSettings);
 els.modal.addEventListener("click",e=>{if(e.target===els.modal)closeSettings();});
 els.provider.addEventListener("change",()=>updateModelHint(true));
 els.toggleKey.addEventListener("click",()=>{const show=els.apiKey.type==="password";
  els.apiKey.type=show?"text":"password";els.toggleKey.textContent=show?"Hide":"Show";});
 els.saveSettings.addEventListener("click",()=>{const s=settingsFromForm();
  localStorage.setItem(STORAGE_KEY,JSON.stringify(s));refreshModeBadge();
  els.settingsStatus.textContent=s.apiKey?`Saved. ${modeBadgeText(s)} — your key stays in this browser.`:"Saved. 🟡 Free Demo Mode — no key added.";
  showToast(s.apiKey?"Live AI Active":"Demo Mode");});
 els.clearKey.addEventListener("click",()=>{localStorage.removeItem(STORAGE_KEY);els.apiKey.value="";
  refreshModeBadge();els.settingsStatus.textContent="Key removed. 🟡 Free Demo Mode.";});
 refreshModeBadge();}
if(typeof module!=="undefined"&&module.exports){
 module.exports={demoResult,normalizeAIPack,parseAIJson,buildPrompt,packToText,parseNumber,money,roundNice,escapeHtml,modeBadgeText,friendlyError,DEFAULT_MODELS,GEMINI_FALLBACK_MODEL,SAMPLES,validateInput};}
