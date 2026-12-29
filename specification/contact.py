"""Render every exported sheet with PDFium. Also make contact sheets by page number."""
import sys
from pathlib import Path
import pypdfium2 as pdfium
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parent.parent
out=root/'tmp/pdfs'
out.mkdir(parents=True,exist_ok=True)
doc=pdfium.PdfDocument(str(root/'output/pdf/RunOrgs-Product-Specification.pdf'))
for i in range(len(doc)):
 if i%100==0:
  poster=Image.new("RGB",(1760,1390),'#ddddda');draw=ImageDraw.Draw(poster)
 pg=doc[i]
 im=pg.render(scale=500/pg.get_width()).to_pil().convert('RGB')
 im.save(out/('proof-%03d.png'%(i+1)))
 im.thumbnail((172,122),Image.Resampling.LANCZOS)
 x,y=i%10*176,(i%100)//10*139
 poster.paste(im,(x,y));draw.text((x+2,y+122),str(i+1),fill='black')
 if i%100==99 or i+1==len(doc):poster.save(out/f'contact-{i//100}.png')
 pg.close()
