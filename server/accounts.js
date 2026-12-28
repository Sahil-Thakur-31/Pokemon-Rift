'use strict';
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const path = require('node:path');
const fs = require('node:fs');
const secret = () => randomBytes(32).toString('base64url');
const digest = token => createHash('sha256').update(token).digest('hex');
const code = () => Array.from({length:6}, ()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
const fail = (message,reason='INVALID') => { throw Object.assign(new Error(message),{reason}); };
const expired = () => fail('Your session ended. Sign in again.','SESSION');
const object = x => x && typeof x==='object' && !Array.isArray(x);
// Free text from players: no control characters, limited length. Names stay on one line.
const cleanText = (v,max,lines=1) => {
  let s=typeof v==='string'?v.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g,''):'';
  s=lines>1?s.split('\n').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean).slice(0,lines).join('\n'):s.replace(/\s+/g,' ').trim();
  return [...s].slice(0,max).join('');
};
// A team as other players see it: species, nickname, ability, item and moves (numbers from the Pokémon export).
const lite = list => (Array.isArray(list)?list:[]).slice(0,6).filter(object).map(b=>{
  const p=Number(b.p??b.pid),moves=Array.isArray(b.m)?b.m:Array.isArray(b.moveNums)?b.moveNums:[];
  return {p:Number.isInteger(p)&&p>0&&p<100000?p:0,n:cleanText(b.n??b.nick,20),
    ab:typeof b.ab==='string'&&/^[a-z0-9_]{1,48}$/.test(b.ab)?b.ab:'',it:typeof b.it==='string'&&/^[a-z0-9_]{1,48}$/.test(b.it)?b.it:'',
    g:['M','F','N'].includes(b.g)?b.g:'',m:moves.slice(0,4).map(Number).filter(n=>Number.isInteger(n)&&n>0&&n<100000)};
});
function encodeProfile(p) {
  const array=(v,min,max,lo,hi)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(n=>Number.isInteger(n)&&n>=lo&&n<=hi);
  if(!object(p)||!Array.isArray(p.team)||p.team.length!==6||!object(p.cfg))fail('Choose a team of six before saving.');
  for(const b of p.team){
    if(!object(b)||!Number.isInteger(b.sp)||b.sp<0||b.sp>9999||typeof b.nick!=='string'||b.nick.length>40||
      !array(b.ty,1,2,0,17)||!array(b.bs,6,6,1,255)||!array(b.nat,2,2,1,5)||!array(b.ev,6,6,0,252)||
      !array(b.iv,6,6,0,31)||!array(b.mv,1,4,0,10000)||![b.it,b.ab].every(x=>typeof x==='string'&&/^[a-z0-9_]{1,48}$/.test(x))||
      (b.pid!=null&&(!Number.isInteger(b.pid)||b.pid<1||b.pid>99999||!array(b.moveNums,b.mv.length,b.mv.length,1,99999))))fail('Check your Pokémon, stats and moves.');
  }
  const text=JSON.stringify({team:p.team,cfg:p.cfg});
  if(text.length>10000)fail('Team data is too large.');
  return text;
}

module.exports=function createAccounts(notify){
  const dir=process.env.ARENA_DATA_DIR||path.join(__dirname,'..','data');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path.join(dir,'arena.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, code TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL, hashed BLOB NOT NULL, profile TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sessions(
      hash TEXT PRIMARY KEY, uid INTEGER REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS links(
      low INTEGER REFERENCES users(id), high INTEGER REFERENCES users(id), sender INTEGER NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(low,high), CHECK(low<high)
    );
    CREATE INDEX IF NOT EXISTS by_high ON links(high);
    CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY, value BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS battles(
      id INTEGER PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, fmt INTEGER NOT NULL, turns INTEGER NOT NULL,
      a INTEGER REFERENCES users(id) ON DELETE SET NULL, aname TEXT NOT NULL, ateam TEXT NOT NULL,
      b INTEGER REFERENCES users(id) ON DELETE SET NULL, bname TEXT NOT NULL, bteam TEXT NOT NULL, winner INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS battles_a ON battles(a,at);
    CREATE INDEX IF NOT EXISTS battles_b ON battles(b,at);`);
  // Profile details added in 1.9.2. Older databases get the new columns; their players count as joining now.
  const columns=db.prepare('PRAGMA table_info(users)').all().map(c=>c.name);
  if(!columns.includes('name'))db.exec("ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''");
  if(!columns.includes('about'))db.exec("ALTER TABLE users ADD COLUMN about TEXT NOT NULL DEFAULT ''");
  if(!columns.includes('joined'))db.exec('ALTER TABLE users ADD COLUMN joined INTEGER NOT NULL DEFAULT 0');
  db.prepare('UPDATE users SET joined=? WHERE joined=0').run(Date.now());
  const one=(sql,...args)=>db.prepare(sql).get(...args);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  // Player ids in battle rooms are made with this key. Keeping it lets a battle carry on after the server restarts.
  run("INSERT OR IGNORE INTO settings VALUES('connectionKey',?)",randomBytes(32));
  const connectionKey=Buffer.from(one("SELECT value FROM settings WHERE name='connectionKey'").value);
  const identity=id=>one('SELECT id,username,code FROM users WHERE id=?',id);
  const lookup=hash=>one('SELECT uid FROM sessions WHERE hash=? AND expires>?',hash,Date.now())?.uid;
  function valid(c){return !!(c.user && c.session && lookup(c.session)===c.user.id)}
  function social(id){
    const rows=db.prepare(`SELECT u.username AS nick,u.code AS tc,l.accepted,l.sender FROM links l
        JOIN users u ON u.id=CASE WHEN l.low=? THEN l.high ELSE l.low END
        WHERE l.low=? OR l.high=? ORDER BY u.username`).all(id,id,id);
    const out={friends:[],incoming:[],sent:[]};
    for(const r of rows)out[r.accepted?'friends':r.sender===id?'sent':'incoming'].push({tc:r.tc,nick:r.nick});
    return out;
  }
  function profile(id){
    const r=one('SELECT profile,revision,name,about,joined FROM users WHERE id=?',id);
    return {profile:JSON.parse(r.profile),revision:r.revision,name:r.name,about:r.about,joined:r.joined};
  }
  // ---------- public profiles, records and battle history ----------
  const userId=name=>typeof name==='string'&&/^[A-Za-z0-9_]{3,16}$/.test(name.trim())?one('SELECT id FROM users WHERE username=?',name.trim())?.id:undefined;
  // What the list of online players shows next to a trainer: display name and online record.
  function card(id){
    const u=one('SELECT name FROM users WHERE id=?',id);
    const r=one(`SELECT SUM(CASE WHEN (a=?1 AND winner=0) OR (b=?1 AND winner=1) THEN 1 ELSE 0 END) AS w,
      SUM(CASE WHEN (a=?1 AND winner=1) OR (b=?1 AND winner=0) THEN 1 ELSE 0 END) AS l FROM battles WHERE kind='online' AND (a=?1 OR b=?1)`,id);
    return {dn:u?.name||'',w:r?.w||0,l:r?.l||0};
  }
  function stats(id){
    const s={played:0,wins:0,losses:0,draws:0,streak:0,best:0,fmt:{1:{w:0,l:0,d:0},2:{w:0,l:0,d:0},3:{w:0,l:0,d:0}},practice:{w:0,l:0,d:0},top:[]};
    const used=new Map();let run=0;
    for(const r of db.prepare('SELECT kind,fmt,winner,a,ateam,bteam FROM battles WHERE a=? OR b=? ORDER BY at,id').all(id,id)){
      const side=r.a===id?0:1,res=r.winner===-1?'d':r.winner===side?'w':'l';
      for(const x of JSON.parse(side?r.bteam:r.ateam))if(x.p)used.set(x.p,(used.get(x.p)||0)+1);
      if(r.kind!=='online'){s.practice[res]++;continue}
      s.played++;if(s.fmt[r.fmt])s.fmt[r.fmt][res]++;
      if(res==='w'){s.wins++;run=run>0?run+1:1}else if(res==='l'){s.losses++;run=run<0?run-1:-1}else{s.draws++;run=0}
      s.best=Math.max(s.best,run);
    }
    s.streak=run;s.top=[...used].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([p,n])=>({p,n}));
    return s;
  }
  function history(id,limit=30){
    return db.prepare(`SELECT b.*,ua.username AS au,ub.username AS bu FROM battles b LEFT JOIN users ua ON ua.id=b.a LEFT JOIN users ub ON ub.id=b.b
      WHERE b.a=?1 OR b.b=?1 ORDER BY b.at DESC,b.id DESC LIMIT ?2`).all(id,limit).map(r=>{
      const side=r.a===id?0:1;
      return {at:r.at,kind:r.kind,fmt:r.fmt,turns:r.turns,result:r.winner===-1?'draw':r.winner===side?'win':'loss',
        opp:side?r.aname:r.bname,user:(side?r.au:r.bu)||null,mine:JSON.parse(side?r.bteam:r.ateam),theirs:JSON.parse(side?r.ateam:r.bteam)};
    });
  }
  function relation(viewer,id){
    if(!viewer)return null;if(viewer===id)return 'self';
    const l=one('SELECT accepted,sender FROM links WHERE low=? AND high=?',Math.min(viewer,id),Math.max(viewer,id));
    return !l?'none':l.accepted?'friends':l.sender===viewer?'sent':'incoming';
  }
  function publicProfile(id,viewer){
    const u=one('SELECT username,code,profile,name,about,joined FROM users WHERE id=?',id);
    if(!u)fail('No trainer with that username.');
    return {username:u.username,name:u.name||u.username,about:u.about,code:u.code,joined:u.joined,
      team:lite(JSON.parse(u.profile).team),stats:stats(id),history:history(id),friend:relation(viewer,id)};
  }
  // One finished battle. players: [{uid,name,team}] for the two sides; winner is 0, 1 or -1 for a draw.
  function recordBattle({kind,fmt,turns,players,winner}){
    const [a,b]=players;
    run('INSERT INTO battles(at,kind,fmt,turns,a,aname,ateam,b,bname,bteam,winner) VALUES(?,?,?,?,?,?,?,?,?,?,?)',Date.now(),kind,fmt,turns,
      a.uid||null,cleanText(a.name,24)||'Trainer',JSON.stringify(lite(a.team)),b.uid||null,cleanText(b.name,24)||'Trainer',JSON.stringify(lite(b.team)),winner);
  }
  const practiceAt=new Map();
  const rates=new Map();
  let deriving=0;
  const dummy=randomBytes(16).toString('hex');
  function limit(ip){
    const now=Date.now();
    for(const [key,v] of rates)if(v.until<=now)rates.delete(key);
    if(!rates.has(ip))rates.set(ip,{until:now+60000,n:0});
    if(++rates.get(ip).n>20||deriving>=4)fail('Too many attempts. Try again in a minute.');
  }
  async function call(c,op,p){
    if(!object(p))fail('Invalid request.');
    if(['register','login','resume'].includes(op)){
      if(c.user)fail('Sign out before switching accounts.');
      if(!c.secure)fail('Use HTTPS or localhost for account access.');
      let id,token;
      if(op==='resume'){
        if(typeof p.token!=='string'||p.token.length!==43)expired();
        token=p.token;id=lookup(digest(token));if(!id)expired();
      }else{
        limit(c.ip);
        const name=typeof p.username==='string'?p.username.trim():'';
        if(!/^[A-Za-z0-9_]{3,16}$/.test(name))fail('Use 3–16 letters, digits or underscores.');
        if(typeof p.password!=='string'||p.password.length<10||p.password.length>128)fail('Use a password with 10–128 characters.');
        const creating=op==='register', text=creating?encodeProfile(p.profile):null;
        const row=one('SELECT id,salt,hashed FROM users WHERE username=?',name);
        const salt=creating?randomBytes(16).toString('hex'):row?.salt||dummy;
        let hashed;
        deriving++;
        try{hashed=await derive(p.password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})}finally{deriving--}
        if(c.ws.readyState!==1)fail('Disconnected.');
        if(creating){
          if(one('SELECT id FROM users WHERE username=?',name))fail('That username is taken. Choose another.');
          let tc=code();while(one('SELECT id FROM users WHERE code=?',tc))tc=code();
          id=run('INSERT INTO users(username,code,salt,hashed,profile,name,about,joined) VALUES(?,?,?,?,?,?,?,?)',name,tc,salt,hashed,text,
            cleanText(p.name,24),cleanText(p.about,160,4),Date.now()).lastInsertRowid;
        }else{
          if(!row||!timingSafeEqual(hashed,row.hashed))fail('Incorrect username or password.');
          id=row.id;
        }
        token=secret();
        run('DELETE FROM sessions WHERE expires<=?',Date.now());
        run('INSERT INTO sessions VALUES(?,?,?)',digest(token),id,Date.now()+7*86400000);
      }
      c.user=identity(id);c.session=digest(token);
      return {token,username:c.user.username,code:c.user.code,...profile(id),social:social(id)};
    }
    // Anyone may check whether a username is free.
    if(op==='available'){
      const name=typeof p.username==='string'?p.username.trim():'';
      if(!/^[A-Za-z0-9_]{3,16}$/.test(name))return {free:false,valid:false};
      return {free:!one('SELECT id FROM users WHERE username=?',name),valid:true};
    }
    if(!valid(c))expired();
    const id=c.user.id;
    if(op==='logout'){
      run('DELETE FROM sessions WHERE hash=?',c.session);
      return {ok:true};
    }
    if(op==='load')return profile(id);
    if(op==='save'){
      const text=encodeProfile(p.profile);
      if(!Number.isSafeInteger(p.revision)||!run('UPDATE users SET profile=?,revision=revision+1 WHERE id=? AND revision=?',text,id,p.revision).changes)
        fail('Your team changed on another device. Choose which version to keep.','CONFLICT');
      const revision=p.revision+1;
      notify(id,{t:'changed',revision},c);
      return {revision};
    }
    if(op==='friends')return social(id);
    if(op==='editProfile'){
      const name=cleanText(p.name,24),about=cleanText(p.about,160,4);
      run('UPDATE users SET name=?,about=? WHERE id=?',name,about,id);
      notify(id,{t:'me',name,about},c);
      return {name,about};
    }
    // A finished battle against the computer rival, as reported by the player's own app.
    if(op==='practice'){
      const fmt=Number(p.fmt),turns=Number(p.turns);
      if(![1,2,3].includes(fmt)||!Number.isInteger(turns)||turns<0||turns>9999||![true,false,null].includes(p.won)||!object(p.rival))fail('Invalid battle.');
      const now=Date.now();if(now-(practiceAt.get(id)||0)<3000)return {ok:false};practiceAt.set(id,now);
      recordBattle({kind:'rival',fmt,turns,winner:p.won===null?-1:p.won?0:1,
        players:[{uid:id,name:c.user.username,team:p.team},{uid:null,name:p.rival.name,team:p.rival.team}]});
      return {ok:true};
    }
    if(!['request','accept','decline','cancel','remove'].includes(op))fail('Unknown action.');
    const tc=typeof p.code==='string'?p.code.toUpperCase().trim():'';
    const other=one('SELECT id FROM users WHERE code=?',tc)?.id;
    if(!other)fail('No trainer found. Check the code and server.');
    if(other===id)fail('That is your own trainer code.');
    const lo=Math.min(id,other),hi=Math.max(id,other);
    const link=one('SELECT * FROM links WHERE low=? AND high=?',lo,hi);
    if(op==='request'){
      if(link)fail(link.accepted?'Already friends.':link.sender===id?'Request already sent.':'This trainer already sent you a request.');
      for(const uid of [id,other])if(one('SELECT COUNT(*) AS n FROM links WHERE low=? OR high=?',uid,uid).n>=150)fail('Friend or request limit reached.');
      run('INSERT INTO links(low,high,sender) VALUES(?,?,?)',lo,hi,id);
    }else{
      if(!link||!!link.accepted!==(op==='remove')||(!link.accepted&&(link.sender===id)!==(op==='cancel')))fail('This request is no longer available.');
      if(op==='accept')run('UPDATE links SET accepted=1 WHERE low=? AND high=?',lo,hi);
      else run('DELETE FROM links WHERE low=? AND high=?',lo,hi);
    }
    const mine=social(id);
    notify(id,{t:'social',social:mine},c);notify(other,{t:'social',social:social(other)});
    return mine;
  }
  return {call,valid,connectionKey,card,publicProfile,userId,recordBattle,lite,fail};
};
