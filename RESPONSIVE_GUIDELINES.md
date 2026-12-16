# Responsive UI Guidelines (Mobile → Laptop → Widescreen)

Yeh file AI assistant / developer dono ke liye rules hai. Goal: har screen pe text readable ho, widescreen pe faint/chhota na lage, navbar balanced rahe, aur images kabhi cut na hon.

---

## 1. Typography (Text & Paragraphs)

### Rules
1. **Fixed `px` font sizes mat use karo.** Fluid sizing use karo: `clamp(min, preferred, max)`.
2. **Body text minimum 16px** (mobile pe bhi). 14px se neeche paragraph nahi.
3. **Widescreen pe text chhota/faint nahi dikhna chahiye** → max size ko 18–20px tak badhne do (1920px+ pe).
4. **Line length 60–75 characters** (`max-width: 65ch`). Widescreen pe paragraph poori width mein mat failao, warna padhna mushkil ho jata hai.
5. **Line-height:** paragraph ke liye `1.6–1.75`, headings ke liye `1.2–1.3`.
6. **Contrast strong rakho.** Paragraph color pure grey (`#999`, `#aaa`) mat rakho. Light bg pe `#1f2937` ya `#374151` (minimum contrast ratio 4.5:1). Dark bg pe `#e5e7eb` ya usse bright.
7. **Font weight:** body `400`, thin weights (`300` ya kam) widescreen pe faint dikhte hain, avoid karo.

### CSS (recommended)

```css
:root {
  /* Fluid type scale: mobile → widescreen */
  --text-sm:   clamp(0.875rem, 0.85rem + 0.15vw, 1rem);
  --text-base: clamp(1rem,     0.95rem + 0.25vw, 1.25rem);   /* 16px → 20px */
  --text-lg:   clamp(1.125rem, 1.05rem + 0.4vw,  1.5rem);
  --text-xl:   clamp(1.25rem,  1.1rem + 0.8vw,   2rem);
  --h3:        clamp(1.25rem,  1.1rem + 0.8vw,   1.75rem);
  --h2:        clamp(1.5rem,   1.2rem + 1.5vw,   2.5rem);
  --h1:        clamp(2rem,     1.4rem + 3vw,     4rem);

  --text-color: #1f2937;   /* strong, not faint */
  --muted-color: #4b5563;  /* secondary text bhi 4.5:1 contrast pe */
}

body {
  font-size: var(--text-base);
  line-height: 1.7;
  color: var(--text-color);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

p {
  max-width: 65ch;        /* readable line length */
  font-size: var(--text-base);
  line-height: 1.7;
}

h1 { font-size: var(--h1); line-height: 1.15; }
h2 { font-size: var(--h2); line-height: 1.2; }
h3 { font-size: var(--h3); line-height: 1.3; }
```

### Tailwind version

```jsx
<p className="text-base md:text-lg 2xl:text-xl leading-relaxed max-w-[65ch] text-gray-800">
```

Widescreen (1920px+) ke liye Tailwind config mein `3xl` breakpoint add karo:

```js
// tailwind.config.js
theme: {
  screens: {
    sm: '640px', md: '768px', lg: '1024px', xl: '1280px',
    '2xl': '1536px', '3xl': '1920px',
  },
}
```

---

## 2. Layout Container (Widescreen pe sab kuch bikhre nahi)

Sabse bada reason ki widescreen pe sab chhota/faint lagta hai: content ek bade khaali canvas pe stretch ho jata hai. Isliye **ek central container** rakho.

```css
.container {
  width: 100%;
  max-width: 1440px;                 /* laptop/desktop */
  margin-inline: auto;
  padding-inline: clamp(1rem, 4vw, 3rem);
}

@media (min-width: 1920px) {
  .container { max-width: 1680px; }  /* widescreen: thoda bada, par unlimited nahi */
}
```

Rules:
- Full-width backgrounds theek hain, **par andar ka content hamesha container mein** ho.
- Widescreen pe sirf side-padding bade, content stretch nahi.
- Sections ki vertical spacing bhi fluid: `padding-block: clamp(3rem, 6vw, 7rem);`

---

## 3. Navbar (Balanced on all screens)

### Rules
1. Navbar ka **inner content bhi wahi `.container`** use kare, taaki logo aur links widescreen pe kone mein na chipak jayein.
2. **Height fluid:** mobile `64px`, laptop `72px`, widescreen `80–88px`.
3. **Nav link font** body se thoda chhota nahi: `clamp(0.95rem, 0.9rem + 0.2vw, 1.125rem)`.
4. **Links ke beech gap fluid:** `gap: clamp(1rem, 2vw, 2.5rem)`.
5. **Logo size fluid:** `height: clamp(32px, 3vw, 48px)`.
6. **Hamburger menu `lg` (1024px) se neeche**, desktop links `lg` se upar. Beech ke sizes (tablet landscape) pe links overflow na hon.
7. Sticky/fixed navbar ho to page content ko `scroll-margin-top` / `padding-top` navbar height ke barabar do.

```css
.navbar {
  position: sticky; top: 0; z-index: 50;
  height: clamp(64px, 5vw, 88px);
  background: #fff;
  box-shadow: 0 1px 0 rgba(0,0,0,.06);
}
.navbar-inner {
  max-width: 1440px;
  margin-inline: auto;
  padding-inline: clamp(1rem, 4vw, 3rem);
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.nav-links {
  display: none;
  gap: clamp(1rem, 2vw, 2.5rem);
  font-size: clamp(0.95rem, 0.9rem + 0.2vw, 1.125rem);
}
.nav-toggle { display: inline-flex; }

@media (min-width: 1024px) {
  .nav-links  { display: flex; }
  .nav-toggle { display: none; }
}
@media (min-width: 1920px) {
  .navbar-inner { max-width: 1680px; }
}
```

Buttons / CTA (navbar ya kahin bhi): `padding: 0.6em 1.2em; font-size: 1rem` (em-based, taaki text ke saath scale ho).

---

## 4. Images (Kisi bhi screen pe crop/cut nahi)

### Rules
1. **Hamesha `max-width: 100%; height: auto;`** (global reset).
2. **Aspect ratio explicitly set karo** (`aspect-ratio`) taaki layout shift na ho.
3. Do cases alag samjho:
   - **Image poori dikhni zaroori hai** (logo, product, poster, certificate, team photo): `object-fit: contain`.
   - **Image container bharni hai** (hero banner, card thumbnail): `object-fit: cover`, aur **`object-position` set karo** taaki important part (chehra/product) cut na ho (e.g. `object-position: center top` ya `50% 30%`).
4. **Fixed height (`h-[400px]`) + `cover` ka combo avoid karo** jahan photo ka important hissa katne ka risk hai. Uski jagah `aspect-ratio` use karo, jo screen ke saath proportionally badle.
5. **Hero image mobile pe alag crop** chahiye ho to `<picture>` se alag source do (mobile ke liye portrait/square, desktop ke liye wide).
6. **Widescreen pe image blurry na ho:** `srcset` + `sizes` do, ya Next.js `<Image>` mein sahi `sizes` prop do.
7. Background images (`background-image`) ke liye: `background-size: cover; background-position: center top;`, aur kabhi fixed height mat do, `min-height` + `aspect-ratio` use karo.

```css
img, video {
  max-width: 100%;
  height: auto;
  display: block;
}

/* Poori image dikhni chahiye (no crop) */
.img-contain {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: contain;
}

/* Container bharna hai, par subject safe rahe */
.img-cover {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  object-position: center 25%;   /* chehra/subject upar hota hai to */
}

@media (max-width: 640px) {
  .img-cover { aspect-ratio: 4 / 5; }   /* mobile pe portrait */
}
```

### Next.js `<Image>`

```jsx
// Poori image, no crop
<Image src={src} alt="..." width={1200} height={800}
  sizes="(max-width: 768px) 100vw, (max-width: 1440px) 50vw, 720px"
  className="w-full h-auto" />

// Fill + cover (parent mein aspect-ratio zaroori)
<div className="relative w-full aspect-[16/9] md:aspect-[21/9]">
  <Image src={src} alt="..." fill
    sizes="100vw"
    className="object-cover object-[center_25%]" />
</div>
```

### Responsive `<picture>`

```html
<picture>
  <source media="(min-width: 1024px)" srcset="hero-wide.webp" />
  <source media="(min-width: 640px)"  srcset="hero-tablet.webp" />
  <img src="hero-mobile.webp" alt="..." class="img-cover" />
</picture>
```

---

## 5. Breakpoints (reference)

| Device            | Width        | Notes                                        |
|-------------------|--------------|----------------------------------------------|
| Mobile            | 360–639px    | Single column, hamburger, 16px body          |
| Tablet            | 640–1023px   | 2 columns, hamburger navbar                  |
| Laptop            | 1024–1535px  | Full navbar, container 1440px max            |
| Desktop           | 1536–1919px  | Body ~18px, spacing thoda zyada              |
| Widescreen / 4K   | 1920px+      | Body ~20px, container 1680px, sections tall  |

---

## 6. Do / Don't

**Do**
- `clamp()`, `rem`, `%`, `vw`, `ch`, `aspect-ratio` use karo.
- Ek hi container pattern poori site mein.
- Paragraph ka `max-width: 65ch`.
- Strong text color, bold-enough weight.

**Don't**
- `font-size: 14px` jaisa fixed size paragraph ke liye.
- Fixed `height: 500px` images/sections pe.
- Pure grey / light weight text widescreen pe.
- `width: 100vw` se bina container ke content stretch karna (horizontal scrollbar bhi aa sakta hai).
- Navbar ko alag width dena aur page content ko alag.

---

## 7. Testing Checklist (har change ke baad)

Chrome DevTools mein in widths pe check karo: **360, 390, 768, 1024, 1280, 1440, 1920, 2560**.

- [ ] Paragraph 16px+ hai aur widescreen pe (1920/2560) faint ya chhota nahi lagta
- [ ] Paragraph line 60–75 characters ke aas-paas hai (poori screen pe nahi faila)
- [ ] Navbar: logo, links, CTA sab aligned; 1024–1280 ke beech links overflow nahi karte
- [ ] Navbar ka content baaki page ke content ke saath left/right edge pe aligned hai
- [ ] Koi bhi image kisi screen pe cut nahi hui (chehra/product/text poora dikhta hai)
- [ ] Koi horizontal scrollbar nahi
- [ ] Mobile pe tap targets 44px+ hain
- [ ] Zoom 200% pe bhi layout toota nahi

---

## 8. AI Assistant ke liye instruction (copy-paste)

> Is project mein responsive rules `RESPONSIVE_GUIDELINES.md` ke hisaab se follow karo. Fluid typography (`clamp`), 65ch paragraph width, ek central container (1440px, widescreen pe 1680px), navbar usi container ke andar, aur images mein `aspect-ratio` + `object-fit`/`object-position` use karo taaki koi bhi image crop na ho. Fixed px font sizes aur fixed height images avoid karo. Change karne ke baad 360, 768, 1024, 1440, 1920 aur 2560 widths pe verify karo.
