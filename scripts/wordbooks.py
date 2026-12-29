"""Build the public exam decks from the ECDICT CSV. Uses only the Python stdlib."""
import csv, json, re, sys, hashlib
from pathlib import Path
from collections import Counter

tags = ('cet6','ielts','cet4','ky','toefl','gre')
sets = {tag: [] for tag in tags}
bank = {}
# Short definitions and original contexts for the first practice items.
edits = dict(x.split('|',1) for x in """
embrace|v.|拥抱；欣然接受|We should ___ new challenges.|ɪmˈbreɪs
explore|v.|探索；探究|Let's ___ the island together.|ɪkˈsplɔːr
inspire|v.|鼓舞；激发|Great teachers ___ curiosity.|ɪnˈspaɪər
potential|n.|潜力；潜能|This idea has great ___.|pəˈtenʃəl
balance|n.|平衡；均衡|She kept her ___ on the ice.|ˈbæləns
expand|v.|扩大；扩展|Reading can ___ your vocabulary.|ɪkˈspænd
protect|v.|保护；防护|The trees ___ us from the wind.|prəˈtekt
coincidence|n.|巧合|What a lovely ___ to meet you here!|kəʊˈɪnsɪdəns
flourish|v.|茁壮成长；繁荣|These plants ___ in the shade.|ˈflʌrɪʃ
preserve|v.|保护；保存|We need to ___ these old buildings.|prɪˈzɜːrv
adapt|v.|适应；改编|Some birds ___ well to city life.|əˈdæpt
climate|n.|气候|The coast has a mild ___.|ˈklaɪmət
observe|v.|观察；遵守|We can ___ the stars from here.|əbˈzɜːrv
harmony|n.|和谐；融洽|The neighbors live in ___.|ˈhɑːrməni
efficient|adj.|高效的|Is there a more ___ way to work?|ɪˈfɪʃənt
abundant|adj.|丰富的；充足的|Fresh fruit is ___ in summer.|əˈbʌndənt
distinct|adj.|不同的；明显的|We heard two ___ sounds.|dɪˈstɪŋkt
reliable|adj.|可靠的|We need a ___ source of information.|rɪˈlaɪəbl
innovative|adj.|创新的|We need an ___ approach.|ˈɪnəveɪtɪv
opportunity|n.|机会；时机|This is a great ___ to learn.|ˌɑːpərˈtuːnəti
achieve|v.|实现；达到|You can ___ your goals.|əˈtʃiːv
conserve|v.|节约；保护|How can we ___ water at home?|kənˈsɜːrv
credible|adj.|可信的|Does his story sound ___ to you?|ˈkredəbəl
incentive|n.|激励；诱因|The bonus is an extra ___ to stay.|ɪnˈsentɪv
illustrate|v.|说明；举例说明|A diagram can ___ the process.|ˈɪləstreɪt
discover|v.|发现|What will we ___ next?|dɪˈskʌvər
essential|adj.|必不可少的|Sleep is ___ for good health.|ɪˈsenʃəl
diverse|adj.|多种多样的|The city has a ___ population.|daɪˈvɜːrs
sufficient|adj.|足够的|Is there ___ time to finish?|səˈfɪʃənt
acquire|v.|获得；习得|Children ___ new skills through play.|əˈkwaɪər
""".strip().splitlines())
ranks = {}
for x in csv.DictReader(open(sys.argv[1],encoding='utf-8-sig')):
    which = set(x['tag'].split()).intersection(tags)
    w = x['word'].strip()
    if not which or not re.fullmatch("[a-z][a-z'-]+",w): continue
    if w in edits:
        pos, gloss, ex, ipa = edits[w].split('|')
    else:
        ex=''
        t = next((t for t in x['translation'].split('\\n') if re.search('[一-龥]',t) and not t.startswith('[')),'')
        pos = re.match(r'^([a-z./& ]{1,15}\.)\s*', t)
        pos = pos[1] if pos else ''
        t=t[len(pos):].strip()
        t=re.sub(r'\([^()]*\)|\[[^\]]*\]|（[^）]*）','',t)
        options=[a.strip(' .:') for a in re.split('[,;，；]', t) if re.search('[一-龥]', a)]
        if not options: continue
        gloss = '；'.join(options[:2]) if len('；'.join(options[:2]))<=16 else options[0]
        if len(gloss)>32: continue
        pos = {'a.':'adj.', 'vt.':'v.', 'vi.':'v.', 'ad.':'adv.'}.get(pos,pos)
        ipa=x['phonetic'].replace("'",'ˈ').replace(':','ː').strip()
    bank[w]=dict(w=w,m=gloss,p=pos,ipa=ipa,**({'ex':ex} if ex else {}))
    ranks[w]=list(edits).index(w) if w in edits else 100+int(hashlib.sha256(w.encode()).hexdigest()[:7],16)
    for tag in which: sets[tag].append(w)
words=list(bank)
for k,ls in sets.items():
    first={'cet6':'embrace','ielts':'explore','cet4':'discover','ky':'potential','toefl':'adapt','gre':'flourish'}[k]
    ls.sort(key=lambda w:-1 if w==first else ranks[w])
    print(k,len(ls),ls[:10])
data={'words':list(bank.values()),'decks':sets}
Path('docs/words.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(len(bank))
