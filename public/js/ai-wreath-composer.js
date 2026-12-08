/**
 * Hoa Viếng Blackstones — Structural Parametric Funeral Wreath Composer (Rule-Based AI Visual Engine)
 * Generates an accurate 768x960 studio funeral flower arrangement directly from customer-selected criteria:
 *   - Layout / Structure (6 distinct architectural forms)
 *   - Color Tone (5 authentic botanical palettes)
 *   - Flower Species (4 distinct petal geometries)
 *   - Aesthetic Style (density, drape & accents)
 *   - Religion / Ceremony (emblems & ribbon styling)
 *   - Custom Condolence Ribbon Text (printed live on the silk sash)
 * 100% deterministic, zero external rate-limit failures, instant <500ms rendering.
 */
(function () {
  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function getPalette(tone) {
    const t = String(tone || '').toLowerCase();
    if (t.includes('vàng')) {
      return {
        primary: ['#FFFFFF', '#FEFCE8', '#FEF08A'],
        accent: ['#FACC15', '#EAB308', '#FDE047'],
        center: '#B45309',
        foliage: ['#14532D', '#166534', '#15803D', '#22C55E'],
        wrap: '#FEF9C3',
        bow: '#B45309',
        ribbonBg: '#3B1822',
        ribbonText: '#FDE68A'
      };
    }
    if (t.includes('tím')) {
      return {
        primary: ['#FFFFFF', '#FAF5FF', '#F3E8FF'],
        accent: ['#C084FC', '#A855F7', '#7E22CE'],
        center: '#FDE047',
        foliage: ['#14532D', '#166534', '#15803D', '#2E7D32'],
        wrap: '#F3E8FF',
        bow: '#6B21A8',
        ribbonBg: '#3B0764',
        ribbonText: '#F3E5AB'
      };
    }
    if (t.includes('xanh')) {
      return {
        primary: ['#FFFFFF', '#F8FAFC', '#ECFDF5'],
        accent: ['#FFFFFF', '#DCFCE7', '#F0FDF4'],
        center: '#84CC16',
        foliage: ['#064E3B', '#14532D', '#166534', '#16A34A', '#22C55E'],
        wrap: '#ECFDF5',
        bow: '#166534',
        ribbonBg: '#064E3B',
        ribbonText: '#F3E5AB'
      };
    }
    if (t.includes('hồng')) {
      return {
        primary: ['#FFFFFF', '#FFF1F2', '#FCE7F3'],
        accent: ['#FBCFE8', '#F9A8D4', '#F472B6'],
        center: '#FDE68A',
        foliage: ['#166534', '#15803D', '#4D7C0F'],
        wrap: '#FDF2F8',
        bow: '#9D174D',
        ribbonBg: '#54202D',
        ribbonText: '#FCE7F3'
      };
    }
    // Default: Trắng tinh khôi
    return {
      primary: ['#FFFFFF', '#F8FAFC', '#FFFDF7'],
      accent: ['#FFFFFF', '#F1F5F9', '#FEFCE8'],
      center: '#EAB308',
      foliage: ['#14532D', '#166534', '#15803D', '#2E7D32'],
      wrap: '#F8FAFC',
      bow: '#1E293B',
      ribbonBg: '#1E1B1C',
      ribbonText: '#F3E5AB'
    };
  }

  function drawLeaf(ctx, x, y, len, wid, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(len * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawPalmFrond(ctx, x, y, len, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    for (let d = 14; d < len; d += 11) {
      const fLen = Math.sin((d / len) * Math.PI) * (len * 0.32) + 8;
      drawLeaf(ctx, d, 0, fLen, 4.5, -0.65, color);
      drawLeaf(ctx, d, 0, fLen, 4.5, 0.65, color);
    }
    ctx.restore();
  }

  // Flower species renderers
  function drawOrchid(ctx, x, y, r, color, centerCol, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(15,23,42,0.16)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    // 5 butterfly petals
    const angles = [-Math.PI / 2, -0.35, Math.PI + 0.35, 0.78, Math.PI - 0.78];
    angles.forEach((a, i) => {
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = color;
      ctx.beginPath();
      const rx = i === 1 || i === 2 ? r * 0.78 : r * 0.58;
      const ry = i === 1 || i === 2 ? r * 0.56 : r * 0.42;
      ctx.ellipse(rx * 0.62, 0, rx * 0.65, ry * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    });
    // Orchid lip center
    ctx.shadowBlur = 0;
    ctx.fillStyle = centerCol;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.1, r * 0.22, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawChrysanthemum(ctx, x, y, r, color, centerCol, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(15,23,42,0.15)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    const layers = [
      { count: 14, rad: r, pw: r * 0.26 },
      { count: 10, rad: r * 0.72, pw: r * 0.22 },
      { count: 7, rad: r * 0.45, pw: r * 0.18 }
    ];
    layers.forEach((ly, li) => {
      for (let i = 0; i < ly.count; i++) {
        const a = (i / ly.count) * Math.PI * 2 + li * 0.3;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(ly.rad * 0.52, 0, ly.rad * 0.52, ly.pw * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }
    });
    ctx.shadowBlur = 0;
    ctx.fillStyle = centerCol;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRose(ctx, x, y, r, color, centerCol, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(15,23,42,0.16)';
    ctx.shadowBlur = 5;
    for (let ring = 3; ring >= 1; ring--) {
      const n = ring * 3 + 2;
      const rr = (r * ring) / 3.1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.5;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr * 0.35, Math.sin(a) * rr * 0.35, rr * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(100,116,139,0.22)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
    ctx.strokeStyle = centerCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
  }

  function drawLily(ctx, x, y, r, color, centerCol, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(15,23,42,0.15)';
    ctx.shadowBlur = 4;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.55, -r * 0.34, r * 1.12, 0);
      ctx.quadraticCurveTo(r * 0.55, r * 0.34, 0, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.26)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.strokeStyle = '#84CC16';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
      ctx.stroke();
      ctx.fillStyle = centerCol;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLotus(ctx, x, y, r, color, centerCol, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(15,23,42,0.15)';
    ctx.shadowBlur = 5;
    for (let layer = 0; layer < 2; layer++) {
      const n = layer === 0 ? 10 : 8;
      const lr = layer === 0 ? r * 1.05 : r * 0.72;
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * Math.PI * 2 + layer * 0.25);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lr * 0.5, -lr * 0.3, lr, 0);
        ctx.quadraticCurveTo(lr * 0.5, lr * 0.3, 0, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.25)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = centerCol;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.13, Math.sin(a) * r * 0.13, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBabyBreath(ctx, x, y, rng) {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 6; i++) {
      const dx = (rng() - 0.5) * 26;
      const dy = (rng() - 0.5) * 26;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 2.5 + rng() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFlowerBySpecies(ctx, species, x, y, r, color, centerCol, rng) {
    const sp = String(species || '').toLowerCase();
    const rot = rng() * Math.PI * 2;
    if (sp.includes('sen')) {
      if (rng() < 0.62) drawLotus(ctx, x, y, r, color, centerCol, rot);
      else drawOrchid(ctx, x, y, r * 0.9, color, centerCol, rot);
    } else if (sp.includes('ly')) {
      if (rng() < 0.55) drawLily(ctx, x, y, r * 1.05, color, centerCol, rot);
      else drawOrchid(ctx, x, y, r * 0.88, color, centerCol, rot);
    } else if (sp.includes('hồng') || sp.includes('baby')) {
      drawRose(ctx, x, y, r * 0.92, color, centerCol, rot);
      if (rng() < 0.55) drawBabyBreath(ctx, x + (rng() - 0.5) * 18, y + (rng() - 0.5) * 18, rng);
    } else {
      // Lan Hồ Điệp & Cúc Mẫu Đơn
      if (rng() < 0.52) drawChrysanthemum(ctx, x, y, r, color, centerCol, rot);
      else drawOrchid(ctx, x, y, r * 0.95, color, centerCol, rot);
    }
  }

  function drawBow(ctx, x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    // Left & right ribbon tails
    ctx.beginPath();
    ctx.moveTo(-6, 6);
    ctx.quadraticCurveTo(-28, 70, -46, 138);
    ctx.lineTo(-22, 130);
    ctx.quadraticCurveTo(-12, 65, 2, 10);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(6, 6);
    ctx.quadraticCurveTo(28, 70, 46, 138);
    ctx.lineTo(22, 130);
    ctx.quadraticCurveTo(12, 65, -2, 10);
    ctx.fill();

    // Left & right loops
    ctx.beginPath();
    ctx.ellipse(-34, -4, 34, 19, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(34, -4, 34, 19, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Center knot
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-12, -12, 24, 24, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawStand(ctx, isWood, drapeColor, heightMode) {
    ctx.save();
    if (isWood) {
      // Natural Korean A-frame wooden easel stand
      const grad = ctx.createLinearGradient(250, 200, 520, 880);
      grad.addColorStop(0, '#C89B6E');
      grad.addColorStop(1, '#8B5E34');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      // Left leg, right leg, center back leg
      ctx.beginPath(); ctx.moveTo(384, 160); ctx.lineTo(230, 875); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(384, 160); ctx.lineTo(538, 875); ctx.stroke();
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(384, 180); ctx.lineTo(384, 835); ctx.stroke();
      // Crossbar
      ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(276, 650); ctx.lineTo(492, 650); ctx.stroke();
      // Sheer chiffon voile draped artistically over wooden easel
      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.beginPath();
      ctx.moveTo(310, 440);
      ctx.quadraticCurveTo(255, 620, 248, 845);
      ctx.lineTo(375, 810);
      ctx.quadraticCurveTo(360, 620, 420, 440);
      ctx.closePath();
      ctx.fill();
    } else {
      // Classic iron/white tripod stand with luxury silk organza skirt
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(384, 240); ctx.lineTo(245, 878); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(384, 240); ctx.lineTo(523, 878); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(384, 240); ctx.lineTo(384, 860); ctx.stroke();

      // Pleated silk drape wrap
      const topY = heightMode === 3 ? 470 : 410;
      const g = ctx.createLinearGradient(260, topY, 508, 860);
      g.addColorStop(0, drapeColor);
      g.addColorStop(1, '#E2E8F0');
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(320, topY);
      ctx.lineTo(448, topY);
      ctx.quadraticCurveTo(495, 660, 512, 865);
      ctx.quadraticCurveTo(384, 892, 256, 865);
      ctx.quadraticCurveTo(273, 660, 320, topY);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      // Fabric folds
      ctx.strokeStyle = 'rgba(148,163,184,0.32)';
      ctx.lineWidth = 2;
      for (let fx = 340; fx <= 430; fx += 22) {
        ctx.beginPath();
        ctx.moveTo(fx, topY + 6);
        ctx.quadraticCurveTo(fx + (fx - 384) * 0.5, 660, fx + (fx - 384) * 1.2, 865);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function populateCluster(ctx, points, palette, species, styleFactor, rng) {
    // 1. Background lush foliage halo
    points.forEach(pt => {
      const leafCount = Math.round((pt.leaves || 3) * styleFactor);
      for (let i = 0; i < leafCount; i++) {
        const a = rng() * Math.PI * 2;
        const col = palette.foliage[Math.floor(rng() * palette.foliage.length)];
        if (rng() < 0.25) {
          drawPalmFrond(ctx, pt.x, pt.y, 44 + rng() * 34, a, col);
        } else {
          drawLeaf(ctx, pt.x + (rng() - 0.5) * 14, pt.y + (rng() - 0.5) * 14, 28 + rng() * 24, 11 + rng() * 8, a, col);
        }
      }
    });
    // 2. Layered blossoms
    points.forEach(pt => {
      const useAccent = rng() < 0.36;
      const colPool = useAccent ? palette.accent : palette.primary;
      const col = colPool[Math.floor(rng() * colPool.length)];
      const rad = (pt.r || 22) * (0.85 + rng() * 0.3);
      drawFlowerBySpecies(ctx, species, pt.x, pt.y, rad, col, palette.center, rng);
    });
  }

  function drawCondolenceBanner(ctx, text, religion, palette) {
    let bannerText = String(text || '').trim();
    if (!bannerText) {
      const rel = String(religion || '').toLowerCase();
      if (rel.includes('công giáo')) bannerText = 'KÍNH VIẾNG • XIN HIỆP Ý CẦU NGUYỆN';
      else if (rel.includes('phật')) bannerText = 'THÀNH KÍNH PHÂN ƯU • VÃNG SANH CỰC LẠC';
      else if (rel.includes('doanh nghiệp')) bannerText = 'BAN GIÁM ĐỐC CÔNG TY — THÀNH KÍNH PHÂN ƯU';
      else bannerText = 'HOA VIẾNG BLACKSTONES — THÀNH KÍNH PHÂN ƯU';
    }
    ctx.save();
    ctx.translate(384, 72);
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = palette.ribbonBg;
    ctx.beginPath();
    ctx.roundRect(-275, -24, 550, 48, 24);
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = palette.ribbonText;
    ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clipped = bannerText.length > 52 ? bannerText.slice(0, 50) + '…' : bannerText;
    ctx.fillText(clipped, 0, 1);
    ctx.restore();
  }

  window.renderParametricFuneralWreath = function (opts) {
    const layout = String(opts.layout || 'Kệ hoa 2 tầng');
    const style = String(opts.style || 'Sang trọng VIP Doanh Nghiệp');
    const tone = String(opts.tone || 'Trắng tinh khôi');
    const flowers = String(opts.flowers || 'Lan Hồ Điệp trắng và Cúc Mẫu Đơn');
    const religion = String(opts.religion || 'Truyền thống / Chung');
    const ribbonText = String(opts.ribbon_text || '').trim();
    const seed = Number(opts.seed || Date.now());

    const rng = seededRandom(seed);
    const palette = getPalette(tone);
    const styleFactor = style.includes('VIP') ? 1.25 : style.includes('Hiện đại') ? 0.95 : 1.05;

    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');

    // 1. Luxury studio marble backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, 960);
    bg.addColorStop(0, '#FDFBF7');
    bg.addColorStop(0.75, '#F5EFEA');
    bg.addColorStop(1, '#E7DDD5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 768, 960);

    // Subtle studio wall panel lines
    ctx.strokeStyle = 'rgba(132,56,75,0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 34, 684, 770);
    ctx.strokeRect(56, 48, 656, 742);

    // Buddhist subtle golden halo if Phật Giáo
    if (religion.includes('Phật') || style.includes('Phật')) {
      const halo = ctx.createRadialGradient(384, 340, 30, 384, 340, 260);
      halo.addColorStop(0, 'rgba(212,175,55,0.22)');
      halo.addColorStop(1, 'rgba(212,175,55,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(384, 340, 260, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floor contact shadow
    const sh = ctx.createRadialGradient(384, 882, 20, 384, 882, 220);
    sh.addColorStop(0, 'rgba(15,23,42,0.22)');
    sh.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(384, 882, 220, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Build structural geometry strictly by chosen layout
    const points = [];
    const lLower = layout.toLowerCase();

    if (lLower.includes('thánh giá')) {
      // CATHOLIC CROSS WREATH STRUCTURE
      drawStand(ctx, false, palette.wrap, 2);
      // Vertical beam (x=384, y=150..630)
      for (let y = 155; y <= 625; y += 26) {
        for (let dx = -24; dx <= 24; dx += 24) {
          points.push({ x: 384 + dx + (rng() - 0.5) * 12, y: y + (rng() - 0.5) * 10, r: 24, leaves: 2 });
        }
      }
      // Horizontal beam (x=190..578, y=295)
      for (let x = 195; x <= 573; x += 26) {
        for (let dy = -22; dy <= 22; dy += 22) {
          points.push({ x: x + (rng() - 0.5) * 10, y: 295 + dy + (rng() - 0.5) * 10, r: 24, leaves: 2 });
        }
      }
      populateCluster(ctx, points, palette, flowers, styleFactor, rng);
      drawBow(ctx, 384, 575, 1.0, palette.bow);
    } else if (lLower.includes('chậu') || lLower.includes('để bàn')) {
      // LUXURY ORCHID POT STRUCTURE
      // Marble pedestal
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(210, 810, 348, 72);
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(210, 810, 348, 72);
      // Luxury ceramic pot
      const potGrad = ctx.createLinearGradient(260, 560, 508, 810);
      potGrad.addColorStop(0, '#FFFFFF');
      potGrad.addColorStop(0.5, '#F8FAFC');
      potGrad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = potGrad;
      ctx.beginPath();
      ctx.moveTo(255, 575);
      ctx.lineTo(513, 575);
      ctx.quadraticCurveTo(500, 745, 455, 810);
      ctx.lineTo(313, 810);
      ctx.quadraticCurveTo(268, 745, 255, 575);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(258, 592); ctx.lineTo(510, 592); ctx.stroke();

      // Broad orchid leaves at pot rim
      for (let i = -3; i <= 3; i++) {
        drawLeaf(ctx, 384 + i * 24, 575, 105, 24, -Math.PI / 2 + i * 0.32, '#14532D');
      }
      // 7 arching orchid stems
      const stems = [-155, -105, -55, 0, 55, 105, 155];
      stems.forEach((dx, si) => {
        const peakY = 215 + Math.abs(dx) * 0.72;
        ctx.strokeStyle = '#15803D';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(384 + dx * 0.25, 575);
        ctx.quadraticCurveTo(384 + dx * 0.75, peakY + 70, 384 + dx * 1.25, peakY + 20);
        ctx.stroke();
        for (let t = 0.28; t <= 1.0; t += 0.16) {
          const sx = (1 - t) * (1 - t) * (384 + dx * 0.25) + 2 * (1 - t) * t * (384 + dx * 0.75) + t * t * (384 + dx * 1.25);
          const sy = (1 - t) * (1 - t) * 575 + 2 * (1 - t) * t * (peakY + 70) + t * t * (peakY + 20);
          points.push({ x: sx, y: sy, r: 24 + (1 - t) * 6, leaves: 1 });
        }
      });
      populateCluster(ctx, points, palette, flowers, styleFactor, rng);
      drawBow(ctx, 384, 620, 0.9, palette.bow);
    } else if (lLower.includes('3 tầng')) {
      // GRAND 3-TIER CEREMONIAL STAND
      drawStand(ctx, false, palette.wrap, 3);
      const tiers = [
        { cx: 384, cy: 205, rx: 115, ry: 75, count: 28 },
        { cx: 384, cy: 390, rx: 180, ry: 100, count: 46 },
        { cx: 384, cy: 585, rx: 205, ry: 85, count: 44 }
      ];
      tiers.forEach(tr => {
        for (let i = 0; i < Math.round(tr.count * styleFactor); i++) {
          const a = rng() * Math.PI * 2;
          const rad = Math.sqrt(rng());
          points.push({
            x: tr.cx + Math.cos(a) * tr.rx * rad,
            y: tr.cy + Math.sin(a) * tr.ry * rad,
            r: 23,
            leaves: 2
          });
        }
      });
      populateCluster(ctx, points, palette, flowers, styleFactor, rng);
      drawBow(ctx, 384, 650, 1.15, palette.bow);
    } else if (lLower.includes('hàn quốc')) {
      // MODERN KOREAN WOODEN EASEL WREATH
      drawStand(ctx, true, palette.wrap, 2);
      // Hollow modern ring (R=145) with rich left-top & right-bottom organic clusters
      const cx = 384, cy = 340, R = 148;
      for (let i = 0; i < Math.round(44 * styleFactor); i++) {
        const a = (i / (44 * styleFactor)) * Math.PI * 2;
        const jitter = (rng() - 0.5) * 34;
        points.push({
          x: cx + Math.cos(a) * (R + jitter),
          y: cy + Math.sin(a) * (R + jitter),
          r: 22,
          leaves: 3
        });
      }
      // Organic lower-right cascade
      for (let i = 0; i < 18; i++) {
        points.push({
          x: 440 + (rng() - 0.5) * 110,
          y: 475 + rng() * 115,
          r: 21,
          leaves: 2
        });
      }
      populateCluster(ctx, points, palette, flowers, styleFactor, rng);
      drawBow(ctx, 310, 505, 0.95, palette.bow);
      drawBow(ctx, 290, 660, 0.72, palette.bow);
    } else if (lLower.includes('vòng hoa tròn')) {
      // CLASSIC SYMMETRICAL ROUND FUNERAL WREATH
      drawStand(ctx, false, palette.wrap, 2);
      const cx = 384, cy = 355;
      // Outer & inner concentric rings leaving solemn center opening
      for (let ring = 0; ring < 2; ring++) {
        const R = ring === 0 ? 168 : 118;
        const n = Math.round((ring === 0 ? 36 : 26) * styleFactor);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          points.push({
            x: cx + Math.cos(a) * (R + (rng() - 0.5) * 18),
            y: cy + Math.sin(a) * (R + (rng() - 0.5) * 18),
            r: 23,
            leaves: 3
          });
        }
      }
      // Top focal crown
      for (let i = 0; i < 12; i++) {
        points.push({ x: cx + (rng() - 0.5) * 110, y: 175 + (rng() - 0.5) * 45, r: 24, leaves: 2 });
      }
      populateCluster(ctx, points, palette, flowers, styleFactor, rng);
      drawBow(ctx, 384, 525, 1.05, palette.bow);
    } else {
      // DEFAULT: KỆ HOA 2 TẦNG (2-TIER LUXURY STAND)
      drawStand(ctx, false, palette.wrap, 2);
      // Upper grand round cluster
      for (let i = 0; i < Math.round(52 * styleFactor); i++) {
        const a = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng());
        points.push({
          x: 384 + Math.cos(a) * 165 * rad,
          y: 290 + Math.sin(a) * 145 * rad,
          r: 24,
          leaves: 2
        });
      }
      // Lower cascading tier
      for (let i = 0; i < Math.round(28 * styleFactor); i++) {
        const a = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng());
        points.push({
          x: 384 + Math.cos(a) * 145 * rad,
          y: 555 + Math.sin(a) * 78 * rad,
          r: 22,
          leaves: 2
        });
      }
      populateCluster(ctx, points, palette, flowers, styleFactor, rng);
      drawBow(ctx, 384, 445, 1.05, palette.bow);
    }

    // 3. Draw Condolence Silk Banner across the top
    drawCondolenceBanner(ctx, ribbonText, religion, palette);

    // 4. Subtle Spec Legend Footer on Studio Canvas
    ctx.save();
    ctx.fillStyle = 'rgba(84,32,45,0.88)';
    ctx.beginPath();
    ctx.roundRect(42, 892, 684, 46, 12);
    ctx.fill();
    ctx.fillStyle = '#F3E5AB';
    ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`BLACKSTONES STUDIO  •  ${layout.toUpperCase()}  •  TONE ${tone.toUpperCase()}  •  GIÁ: LIÊN HỆ`, 384, 915);
    ctx.restore();

    return canvas.toDataURL('image/jpeg', 0.88);
  };
})();
