/* Sumi no Machi: the ASCII view, carried over from the first version of the game. */
window.SUMI = window.SUMI || {};
(function () {
"use strict";
const asciiBuf = document.createElement('canvas');
const actx = asciiBuf.getContext('2d', { willReadFrequently: true });
const clamp = (v,a,b)=>v<a?a:v>b?b:v;
const lerp = (a,b,t)=>a+(b-a)*t;
const noise = x=>{ const s=Math.sin(x*127.1+311.7)*43758.5453; return s-Math.floor(s); };
const lerpC = (a,b,t)=>a.map((v,i)=>Math.round(lerp(v,b[i],t)));
SUMI.ascii = function (ctx, src, W, H, nightAmount) {
  const fs = Math.max(11, Math.round(W/100));
  const font = `${fs}px ui-monospace, Menlo, Consolas, "Courier New", monospace`;
  ctx.font = font;
  const cw = ctx.measureText('M').width || fs*0.6;
  const ch = fs*1.16;
  const cols = Math.max(4, Math.floor(W/cw)), rows = Math.max(4, Math.floor(H/ch));
  if(cols<4||rows<4) return;

  asciiBuf.width = cols; asciiBuf.height = rows;
  actx.imageSmoothingEnabled = true;
  actx.clearRect(0,0,cols,rows);
  actx.drawImage(src, 0,0, cols, rows);

  let data;
  try{ data = actx.getImageData(0,0,cols,rows).data; }catch(e){ return; }

  // luminance plane, edge-clamped so the Sobel has no wrap at the border
  const raw = new Float32Array(cols*rows);
  for(let i=0,n=cols*rows;i<n;i++){
    const j=i*4;
    raw[i] = data[j]*0.299 + data[j+1]*0.587 + data[j+2]*0.114;
  }
  // box blur: paper grain is ±6 luminance and its gradient is pure noise,
  // which the Sobel would otherwise print as dust all over the page
  const blur = (src, rad)=>{
    const out = new Float32Array(cols*rows);
    for(let r=0;r<rows;r++){
      for(let cIdx=0;cIdx<cols;cIdx++){
        let sum=0, n=0;
        for(let dy=-rad;dy<=rad;dy++){
          const rr=r+dy; if(rr<0||rr>=rows) continue;
          for(let dx=-rad;dx<=rad;dx++){
            const cc=cIdx+dx; if(cc<0||cc>=cols) continue;
            sum += src[rr*cols+cc]; n++;
          }
        }
        out[r*cols+cIdx] = sum/n;
      }
    }
    return out;
  };
  const L = blur(raw, 1);

  // Two local references, both built the same way: a separable max filter.
  //   BG  — the brightest cell within a 13-cell radius. It follows the
  //         paper through the vignette and the mist, so "dark" means
  //         "darker than the page around it" instead of "darker than a
  //         constant". That constant was the bug: the page itself darkened
  //         toward the edges, the ramp read that as ink, and the dithered
  //         tone printed a dot field over the whole lower half.
  //   HP  — luminance minus a wide box blur. Smooth gradients have no local
  //         slope, so the ranges' five-percent wash contributes nothing and
  //         only a real silhouette produces a contour.
  const localMax = (src, rad)=>{
    const tmp = new Float32Array(cols*rows), out = new Float32Array(cols*rows);
    for(let r=0;r<rows;r++){
      for(let cIdx=0;cIdx<cols;cIdx++){
        let m = -1e9;
        for(let dx=-rad;dx<=rad;dx++){
          const cc=cIdx+dx; if(cc<0||cc>=cols) continue;
          const v = src[r*cols+cc]; if(v>m) m=v;
        }
        tmp[r*cols+cIdx] = m;
      }
    }
    for(let r=0;r<rows;r++){
      for(let cIdx=0;cIdx<cols;cIdx++){
        let m = -1e9;
        for(let dy=-rad;dy<=rad;dy++){
          const rr=r+dy; if(rr<0||rr>=rows) continue;
          const v = tmp[rr*cols+cIdx]; if(v>m) m=v;
        }
        out[r*cols+cIdx] = m;
      }
    }
    return out;
  };
  const BG = localMax(L, 6);
  const WIDE = blur(L, 6);
  const HP = new Float32Array(cols*rows);
  let hpMax = 1;
  for(let i=0,n=cols*rows;i<n;i++){
    HP[i] = L[i] - WIDE[i];
    if(Math.abs(HP[i]) > hpMax) hpMax = Math.abs(HP[i]);
  }
  // cap the gain: a whole-page night that flattens every edge must not make
  // the noise floor look like contour
  const NORM = Math.min(255/hpMax, 8);
  const at = (c,r)=>HP[(r<0?0:r>=rows?rows-1:r)*cols + (c<0?0:c>=cols?cols-1:c)] * NORM;

  ctx.fillStyle = '#f2ecdf';
  ctx.fillRect(0,0,W,H);

  const inkCol = lerpC([26,23,18],[88,104,128], nightAmount*0.85);
  ctx.fillStyle = `rgb(${inkCol[0]},${inkCol[1]},${inkCol[2]})`;
  ctx.font = font;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const RAMP = " .:-=+*#%@";
  const last = RAMP.length-1;
  // ordered dither: rounding the tone to the nearest glyph turns every 4%
  // wash into a field of dots, dithering keeps the average honest instead
  const BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];

  // gradients, computed once so neighbouring cells can be compared
  const GX = new Float32Array(cols*rows), GY = new Float32Array(cols*rows);
  const MAG= new Float32Array(cols*rows);
  for(let r=0;r<rows;r++){
    for(let cIdx=0;cIdx<cols;cIdx++){
      const gx = (at(cIdx+1,r-1)+2*at(cIdx+1,r)+at(cIdx+1,r+1))
               - (at(cIdx-1,r-1)+2*at(cIdx-1,r)+at(cIdx-1,r+1));
      const gy = (at(cIdx-1,r+1)+2*at(cIdx,r+1)+at(cIdx+1,r+1))
               - (at(cIdx-1,r-1)+2*at(cIdx,r-1)+at(cIdx+1,r-1));
      const i=r*cols+cIdx;
      GX[i]=gx; GY[i]=gy; MAG[i]=Math.abs(gx)+Math.abs(gy);
    }
  }
  const magAt=(c,r)=>MAG[clamp(r,0,rows-1)*cols + clamp(c,0,cols-1)];

  // The far band reads the *raw* plane, not the high-pass. A mountain skyline
  // is a step of four to nine levels; the mist that softens it is a slope of
  // under half a level per cell, so a vertical difference separates them.
  // That step is small enough to sit beside the grain, so it is measured on a
  // horizontally averaged plane: a crest runs along the page and survives the
  // average, grain does not.
  const FAR = new Float32Array(cols*rows);
  for(let r=0;r<rows;r++){
    for(let cIdx=0;cIdx<cols;cIdx++){
      let sum=0, n=0;
      for(let dx=-3;dx<=3;dx++){
        const cc=cIdx+dx; if(cc<0||cc>=cols) continue;
        sum += L[r*cols+cc]; n++;
      }
      FAR[r*cols+cIdx] = sum/n;
    }
  }
  const farAt=(c,r)=>FAR[clamp(r,0,rows-1)*cols + clamp(c,0,cols-1)];
  // how much the page darkens over the four rows ending here: the crest is
  // the row where that number is largest for this column
  const DROP = new Float32Array(cols*rows);
  for(let r=0;r<rows;r++){
    for(let cIdx=0;cIdx<cols;cIdx++){
      DROP[r*cols+cIdx] = farAt(cIdx, r-3) - farAt(cIdx, r);
    }
  }
  const dropAt=(c,r)=>DROP[clamp(r,0,rows-1)*cols + clamp(c,0,cols-1)];

  for(let r=0;r<rows;r++){
    const line = [];
    const isFar = false;   // the town now fills the page; there is no fixed skyline band
    for(let cIdx=0;cIdx<cols;cIdx++){
      const i=r*cols+cIdx;
      const lum = L[i];
      // Tone is measured against the page *around* the cell, not against a
      // constant. The vignette and the mist darken the paper itself by up to
      // forty levels toward the edges; against a fixed 236 that is "ink",
      // and the dither dutifully fills the margins with dots. Against the
      // local maximum it is simply the page.
      const dark = clamp((BG[i] - lum)/150, 0, 1);   // 0 on paper, 1 on ink
      let g = ' ';

      if(isFar){
        // Skyline only. A mountain in sumi-e is a stroke along its crest and
        // nothing else; its body is the mist you don't draw. A Sobel is the
        // wrong tool here — a crest is a wide, near-horizontal step, so its
        // gradient is spread across several cells and each one is weak.
        // Instead take the vertical difference and keep only the cell where
        // that difference is steepest: the top of the step. Above it the
        // page is flat, below it the slope eases. One glyph per column, and
        // the mist (under half a level per cell) never qualifies.
        const drop = DROP[i];
        if(drop > 2.6){
          // keep only the row where the fall is steepest, one crest per
          // column, so a range is a line and not a smear of them
          if(drop >= dropAt(cIdx, r-1) && drop >= dropAt(cIdx, r+1)){
            g = '-';
            // break the line where the range is faintest, so it reads as
            // distance instead of as a ruled edge
            if(drop < 5 && noise(r*7.7+cIdx*3.1) > 0.30) g = '.';
          }
        }
        line.push(g);
        continue;
      }

      // 1. tone: a roof plane, a wall in shadow, a dense pine reads as a
      //    mass of glyphs of the right weight. The floor is high on purpose:
      //    dithering a faint wash prints a dot field that stops reading as
      //    paper.
      if(dark > 0.22){
        const v = dark*last;
        let k = Math.floor(v);
        if(v-k > (BAYER[r&3][cIdx&3]+0.5)/16) k++;
        if(k>0) g = RAMP[Math.min(last,k)];
      }

      // 2. contour: the gradient runs across the edge, so the stroke runs
      //    along it. Only where NMS says this is the ridge of the edge, or
      //    the whole page becomes a wireframe of every tile hairline.
      const thr = 150;
      const mag = MAG[i];
      if(mag > thr){
        const gx=GX[i], gy=GY[i];
        const sx = gx>0?1:gx<0?-1:0, sy = gy>0?1:gy<0?-1:0;
        const ridge = !(mag < magAt(cIdx+sx,r+sy) || mag < magAt(cIdx-sx,r-sy));
        if(ridge){
          const strong = mag > 215;
          // a strong edge cuts through the mass; a weak one only fills
          // the emptiness (thin posts, lantern hooks, pine needles)
          if(strong || g===' '){
            const e = clamp((mag-thr)/(thr*5),0,1);
            let phi = Math.atan2(gy,gx)*180/Math.PI + 90;
            phi = ((phi%180)+180)%180;
            if(phi<22.5 || phi>=157.5) g='-';
            else if(phi<67.5) g='\\';
            else if(phi<112.5) g='|';
            else g='/';
            if(e<0.30) g = '.';
          }
        }
      }
      line.push(g);
    }
    const s = line.join('');
    if(s.trim().length) ctx.fillText(s, 0, r*ch);
  }
};
})();
