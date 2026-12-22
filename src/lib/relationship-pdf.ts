import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Capacitor } from '@capacitor/core';
import { comparisonWheelSvg } from './comparison-wheel';
import type { RelationshipReport } from './relationship-report';

async function wheelPng(r: RelationshipReport) {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(comparisonWheelSvg(r.wheel));
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 800;
  c.getContext('2d')!.drawImage(img,0,0,800,800);
  return c.toDataURL('image/png');
}

export async function relationshipPdf(r: RelationshipReport): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setTitle(r.title + ' · Spellful');
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const plum = rgb(.19,.13,.24), ink = rgb(.16,.14,.18);
  let page = doc.addPage([595,842]), y = 790;
  const margin = 48, width = 499;
  function space(height:number) {
    if (y-height < 50) { page = doc.addPage([595,842]); y = 790; }
  }
  const measurement = document.createElement('canvas').getContext('2d')!;
  async function paragraph(value:string, size=10.5, strong=false) {
    const font = strong ? bold : regular;
    const text = value.replaceAll('′','’');
    measurement.font = (strong ? 'bold ' : '') + size + 'px Arial, sans-serif';
    function measure(s:string) {
      try { return font.widthOfTextAtSize(s,size); } catch { return measurement.measureText(s).width; }
    }
    const lines:string[] = [];
    let pending = '';
    for (const word of text.split(/\s+/)) {
      if (pending && measure(pending+' '+word)>width) { lines.push(pending); pending=''; }
      if (measure(word)>width) {
        for (const ch of word) {
          if (pending && measure(pending+ch)>width) { lines.push(pending); pending=''; }
          pending+=ch;
        }
      } else pending += (pending ? ' ' : '') + word;
    }
    if (pending) lines.push(pending);
    if (strong) space(lines.length*(size+4)+28);
    for (const line of lines) {
      const step = size+4;
      space(step);
      try { font.encodeText(line); page.drawText(line,{x:margin,y,size,font,color:strong ? plum : ink}); }
      catch {
        // Browser fonts preserve names and place names outside the built-in PDF font.
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(width*3); canvas.height = Math.ceil((step+4)*3);
        const ctx = canvas.getContext('2d')!;
        ctx.scale(3,3); ctx.font=measurement.font; ctx.fillStyle='#302238'; ctx.fillText(line,0,size+1);
        const img = await doc.embedPng(canvas.toDataURL('image/png'));
        page.drawImage(img,{x:margin,y:y-(step+4-size-1),width:canvas.width/3,height:canvas.height/3});
      }
      y-=step;
    }
    y-=4;
  }
  await paragraph('SPELLFUL',11,true);
  await paragraph(r.title,24,true);
  await paragraph(r.people.join(' & '),16,true);
  for (const line of r.birthLines) await paragraph(line);
  await paragraph(r.overview);
  const wheel = await doc.embedPng(await wheelPng(r));
  space(235);
  page.drawImage(wheel,{x:(595-220)/2,y:y-220,width:220,height:220}); y-=235;
  await paragraph('Inner gold · '+r.people[0]+'     Outer lavender · '+r.people[1]);
  await paragraph('Natal placements',15,true);
  for (const [body,a,b] of r.placements) await paragraph(body+'     '+a+'   /   '+b);
  for (const section of r.sections) {
    y-=7; await paragraph(section.title,15,true);
    if (section.intro) await paragraph(section.intro);
    for (const entry of section.entries) {
      await paragraph(entry.title,11,true);
      await paragraph(entry.text);
    }
  }
  const pages = doc.getPages();
  pages.forEach((p,i) => p.drawText('Spellful  /  '+r.title+'                                     '+(i+1)+' of '+pages.length,
    {x:margin,y:27,size:9,font:regular,color:plum}));
  return new File([new Uint8Array(await doc.save()).buffer], 'Spellful-'+r.mode+'-compatibility.pdf',{type:'application/pdf'});
}

export function downloadPdf(file:File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href=url; a.download=file.name;
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url),60_000);
}
export function canSharePdf(file:File) {
  return Capacitor.isNativePlatform() || !!navigator.canShare?.({files:[file]});
}
export async function sharePdf(file:File) {
  if (!Capacitor.isNativePlatform()) {
    await navigator.share({title:'Spellful compatibility report',files:[file]});
    return;
  }
  const [{Filesystem,Directory},{Share}] = await Promise.all([import('@capacitor/filesystem'),import('@capacitor/share')]);
  const reader = new FileReader();
  const data = await new Promise<string>((resolve,reject) => {
    reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const path = 'reports/'+crypto.randomUUID()+'/'+file.name;
  const {uri} = await Filesystem.writeFile({path,directory:Directory.Cache,data,recursive:true});
  try { await Share.share({files:[uri],title:'Spellful compatibility report'}); }
  finally { await Filesystem.deleteFile({path,directory:Directory.Cache}).catch(() => {}); }
}
