# Builds the redesign: python3 build.py, then node chk.js
import json,re,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
# each picture's address in the design canvas (art-ids.json); a new picture has to be uploaded there first
U={f.split('.')[0]:'/_blob/'+i for f,i in json.load(open('art-ids.json')).items()}
HR=json.load(open('hero.json'))
D=json.load(open('titles.json'));P=D['P']
for p in P:
    if p['id'] in HR['feat']: p['b']=1
HR['L'].pop('m27205',None)
j=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
gen=sorted({g for p in P for g in p['g']})
data=f"const T={j(P)};\nconst CH={j(D['ch'])};\nconst SHEET={j([U[f'sheet{i}'] for i in range(4)])};\nconst BACK={j({k[2:]:v for z in ('b_','h_') for k,v in U.items() if k.startswith(z)})};\nconst ICON={j({k[2:]:v for k,v in U.items() if k.startswith('i_')})};\nconst LG={j(HR['L'])};\nconst LGS={j([U['logos'],HR['rows']])};\nconst FEAT={j(HR['feat'])};\nconst LOGO={j(U['logo'])};\n"
st=lambda p,z=18:f'<svg width="{z}" height="{z}" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">{p}</svg>'
nav={'Home':'<path d="M2.500 8L9 2.500 15.500 8v7.500h-4.500V11H7v4.500H2.500z"/>','New':'<rect x="2.500" y="3.500" width="13" height="12" rx="2.500"/><path d="M2.500 7h13M6 2v3M12 2v3"/>','Top10':'<path d="M3 15v-4M7 15V8M11 15V5M15 15V2.500"/>','Tonight':'<path d="M15 10.800A6.500 6.500 0 1 1 7.200 3a5.200 5.200 0 0 0 7.800 7.800z"/>','Browse':'<rect x="2.500" y="2.500" width="5.500" height="5.500" rx="1.500"/><rect x="10" y="2.500" width="5.500" height="5.500" rx="1.500"/><rect x="2.500" y="10" width="5.500" height="5.500" rx="1.500"/><rect x="10" y="10" width="5.500" height="5.500" rx="1.500"/>','Watchlist':'<path d="M4.500 2.500h9v13L9 12l-4.500 3.500z"/>'}
ps='<span class="ps" style="background-image: url({{ t.sh }}); background-position: {{ t.bp }}"></span>'
card='<button type="button" key="{{ t.id }}" class="card" onClick="{{ t.open }}">'+ps+'<span class="cap"><sc-if value="{{ t.ranked }}"><span class="rk">{{ t.no }}</span></sc-if><span class="cp"><span class="nm">{{ t.n }}</span><span class="sb"><img class="ico" src="{{ t.ic }}" alt="">{{ t.sub }}</span></span></span></button>'
I=dict(PAUSE='<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2.500 1.500h2.500v9H2.500zM7 1.500h2.500v9H7z"/></svg>',PLAY='<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3 1.200v9.600L10.500 6z"/></svg>',LOGO=U['logo'],FIND=st('<circle cx="8" cy="8" r="5"/><path d="M11.800 11.800L15.500 15.500"/>',16),
 GEAR=st('<path d="M2.500 5.500h6M13 5.500h2.500M2.500 12.500H5M9.500 12.500h6"/><circle cx="10.800" cy="5.500" r="2.200"/><circle cx="7.200" cy="12.500" r="2.200"/>'),
 ALL=st(nav['Browse'],20),PREV=st('<path d="M11 4L6 9l5 5"/>',16),NEXT=st('<path d="M7 4l5 5-5 5"/>',16),SHARE=st('<path d="M9 11V2.500M6 5l3-3 3 3M5.500 8h-2v7.500h11V8h-2"/>',16),
 TICK=st('<path d="M4 9.500l3.500 3.500L14 5.500"/>',14),PLUS=st('<path d="M9 3.500v11M3.500 9h11"/>',14),
 MORE='<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.400"/><circle cx="8" cy="8" r="1.400"/><circle cx="13" cy="8" r="1.400"/></svg>',
 NAVI=''.join('<sc-if value="{{ n.i%s }}">%s</sc-if>'%(k,st(v)) for k,v in nav.items()),GENRES=''.join(f'<option>{g.replace("&","&amp;")}</option>' for g in gen),
 CARD=card,CARDM=card.replace('{{ t.','{{ m.'),ROW='<button type="button" class="li" onClick="{{ t.open }}"><sc-if value="{{ t.ranked }}"><span class="no">{{ t.no }}</span></sc-if>'+ps+'<span class="cp"><span class="nm">{{ t.n }}</span><span class="sb">{{ t.row }}</span></span><span class="rt">{{ t.stars }}</span></button>')
body=re.sub(r'@([A-Z]+)@',lambda m:I[m[1]],open('m.html').read())
css=open('m.css').read();js=open('m.js').read()
os.makedirs('project',exist_ok=True)
for fn,t,w,h in(('Tenner.dc.html','Tenner',1440,900),('Phone.dc.html','Tenner on a phone',390,844)):
    open('project/'+fn,'w').write(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{t}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>
{css}
@media (prefers-reduced-motion:reduce){{*{{transition:none!important;animation:none!important}}}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
{data}{js}
</script>
</body>
</html>
''')
c=json.load(open('canvas.json'))
c['boards']['Tenner.dc.html']['h']=900
json.dump(c,open('project/canvas.json','w'),indent=1)
open('chk.js','w').write('class DCLogic{setState(o){Object.assign(this.state,typeof o=="function"?o(this.state):o)}}\n'+data+js+'''
const c=new Component();const bad=new Set();
const go=(l)=>{const r=c.renderVals();for(const m of require("fs").readFileSync("m.html","utf8").matchAll(/{{ ([a-zA-Z0-9]+)/g))if(!(m[1] in r)&&!"nvktdhgcemsa".includes(m[1]))bad.add(l+m[1]);return r};
for(const v of ["Home","New","Top 10","Tonight","Browse","Watchlist","Settings"]){c.state.view=v;go(v)}
c.state.view="Home";for(const s of S.map(x=>[x[0]]).concat([["netflix","disney"]])){c.state.svc=s;const r=go(s);console.log(s.join(),r.hero[0]&&r.hero[0].onl,r.hero[0]&&r.hero[0].n,r.shelves.map(x=>x.name+":"+x.items.length).join(" | "))}
c.state.svc=[];console.log(go("").shelves.map(x=>x.name+":"+x.items.length).join(" | "));for(const t of T){c.state.view="Title";c.state.id=t.id;go("T")}console.log("missing",[...bad])''')
