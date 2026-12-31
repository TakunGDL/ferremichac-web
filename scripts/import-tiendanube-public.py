"""Convert a Tiendanube CSV into public-only static content; do not commit the raw CSV."""
import csv, collections, pathlib, sys, json, unicodedata, re, uuid
from html.parser import HTMLParser

class Plain(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.parts=[]; self.skip=0
    def handle_starttag(self, tag, attrs):
        if tag in ('script','style'): self.skip+=1
        if tag in ('p','br','div','li','tr'): self.parts.append(' ')
    def handle_endtag(self, tag):
        if tag in ('script','style'): self.skip=max(0,self.skip-1)
        if tag in ('p','div','li','tr'): self.parts.append(' ')
    def handle_data(self, data):
        if not self.skip: self.parts.append(data)
def plain(s):
    p=Plain();p.feed(s);p.close();return re.sub(r'\s+',' ',' '.join(p.parts)).strip()[:2000] or None
def stable(s): return str(uuid.uuid5(uuid.NAMESPACE_URL,'ferremichac:'+s))
def slug(s): return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip('-')
def price(s):
    if not s.strip(): return None
    s=s.strip()
    if re.fullmatch(r'\d{1,3}(,\d{3})+\.\d{2}',s): s=s.replace(',','')
    elif not re.fullmatch(r'\d+(\.\d{2})?',s): raise ValueError('Formato de precio no reconocido: '+s)
    x=float(s)
    return x if x>0 else None
def read(p):
    try: data=p.read_text(encoding='utf-8-sig')
    except UnicodeDecodeError: data=p.read_text(encoding='cp1252')
    import io
    return csv.DictReader(io.StringIO(data),delimiter=';')
def main():
    path=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2]); groups=collections.defaultdict(list); categories={}; products=[]
    for row in read(path): groups[row['Identificador de URL'].strip()].append(row)
    for key, rows in groups.items():
        primary=[r for r in rows if r['Nombre'].strip()]
        if len(primary)!=1 or not key: raise ValueError('Invalid product group')
        p=primary[0]
        if p['Mostrar en mi tienda en línea'].strip().upper() != 'SÍ' or p['Visibilidad'].strip().lower()!='visible': continue
        cats=[]
        for name in p['Categorías'].split(','):
            name=name.strip()
            if not name: continue
            cat=slug(name)
            categories[cat]={'id':stable('category:'+cat),'name':name,'slug':cat}
            cats.append(categories[cat]['id'])
        variants=[]
        for i,v in enumerate(rows):
            attrs={v['Nombre de propiedad '+str(j)].strip():v['Valor de propiedad '+str(j)].strip() for j in (1,2,3) if v['Nombre de propiedad '+str(j)].strip() and v['Valor de propiedad '+str(j)].strip()}
            variants.append(dict(id=stable('variant:'+key+':'+str(i)),sku=v['SKU'].strip() or None,barcode=v['Código de barras'].strip() or None,attributes=attrs,price=price(v['Precio']),promotionalPrice=price(v['Precio promocional']),currency='MXN'))
        products.append(dict(id=stable('product:'+key),name=p['Nombre'].strip(),slug=key,brand=p['Marca'].strip() or None,description=plain(p['Descripción']),seoTitle=plain(p['Título para SEO']),seoDescription=plain(p['Descripción para SEO']),freeShipping=False,categoryIds=cats,variants=variants,images=[]))
    assert products
    products.sort(key=lambda x:x['name'].casefold())
    out.mkdir(parents=True,exist_ok=True)
    target=out/'products';target.mkdir(exist_ok=True)
    if list(target.glob('*.json')): raise ValueError('Use an empty output directory; do not overwrite edits')
    def save(path,obj):path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    save(out/'categories.json',sorted(categories.values(),key=lambda x:x['name']))
    for i in range(0,len(products),40):
        save(target/f'{i//40+1:02}.json',products[i:i+40])
    print('products',len(products),'variants',sum(len(p['variants']) for p in products),'categories',len(categories),'photos',0)
if __name__=='__main__': main()
