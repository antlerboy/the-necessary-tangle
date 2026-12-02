from pathlib import Path
import json, re, subprocess, shutil, hashlib
from pypdf import PdfReader
from PIL import Image, ImageOps, ImageDraw
root = Path(__file__).resolve().parent.parent
out = root / 'test-results'
pdf = out / 'print-layout.pdf'
reader = PdfReader(str(pdf))
texts = [page.extract_text() or '' for page in reader.pages]
joined = '\n'.join(texts)
assert 'PRINTSTART' in joined and 'PRINTEND' in joined, 'Long response was clipped'
flat = re.sub(r'\s+', ' ', joined)
for i in range(1,61):
    assert f'Printed note line {i}:' in flat, f'Missing note line {i}'
start = next(i for i,t in enumerate(texts) if 'PRINTSTART' in t)
end = next(i for i,t in enumerate(texts) if 'PRINTEND' in t)
assert end > start, 'Long response did not flow across printed pages'
examples = json.loads((root/'data/examples.json').read_text(encoding='utf-8-sig'))
missing = [e['title'] for e in examples if re.sub(r'\s+',' ',e['title']) not in flat]
assert not missing, missing
renderer = shutil.which('pdftoppm')
assert renderer, 'Poppler pdftoppm is required for visual review'
renders = out/'print-renders'/hashlib.sha256(pdf.read_bytes()).hexdigest()[:12]
renders.mkdir(exist_ok=True, parents=True)
subprocess.run([renderer,'-r','40','-png',str(pdf),str(renders/'thumb')],check=True,capture_output=True,creationflags=0x08000000)
thumbs = sorted(renders.glob('thumb-*.png'))
assert len(thumbs) == len(texts), 'Not every page was rendered'
contacts = []
for begin in range(0,len(thumbs),48):
    batch = thumbs[begin:begin+48]
    cell_w,cell_h = 348,510
    sheet = Image.new('RGB',(6*cell_w,((len(batch)+5)//6)*cell_h),'#dedede')
    draw = ImageDraw.Draw(sheet)
    for j,p in enumerate(batch):
        im=Image.open(p).convert('RGB')
        im.thumbnail((330,480))
        x=(j%6)*cell_w+8; y=(j//6)*cell_h+24
        sheet.paste(im,(x,y))
        draw.text((x,y-19),f'Page {begin+j+1}',fill='black')
    target = renders/f'contact-{begin//48+1}.png'
    sheet.save(target)
    contacts.append(target.name)
focus = sorted(set([0,1,start,end,len(texts)-1]))
for index in focus:
    subprocess.run([renderer,'-f',str(index+1),'-l',str(index+1),'-r','100','-singlefile','-png',str(pdf),str(renders/f'focus-{index+1}')],check=True,capture_output=True,creationflags=0x08000000)
report = dict(status='content_and_render_passed',pages=len(texts),all60LongNoteLines=True,longNotePages=[start+1,end+1],all17ExerciseTitles=True,renderedPages=len(thumbs),renderDirectory=str(renders.relative_to(out)),contactSheets=contacts,focusPages=[i+1 for i in focus],lowTextPages=[i+1 for i,t in enumerate(texts) if len(t.strip())<40],pdfBytes=pdf.stat().st_size,pdfSha256=hashlib.sha256(pdf.read_bytes()).hexdigest(),visualReview='pending independent image inspection')
(out/'print-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report))
