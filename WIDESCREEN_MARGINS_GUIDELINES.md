# Widescreen Margins Guidelines (Left/Right khaali jagah ka control)

`RESPONSIVE_GUIDELINES.md` aur `ECOMMERCE_RESPONSIVE_GUIDELINES.md` ke saath use karo.

## Problem
Container ki `max-width` ki wajah se widescreen (1920px+) pe left-right khaali jagah dikhti hai. Container hataya to content stretch hota hai: paragraph lines bahut lambi, cards/photos zarurat se bade. Isliye container rakhna hai, par khaali jagah ko design ka hissa banana hai.

## Final Approach (do cheezein saath mein)

### 1. Backgrounds full-width, content container mein
- Har section (hero, features, products, footer) ka **background/color/image poori screen width** pe jaye.
- Sirf andar ka content `.container` mein ho.
- Isse side ki jagah "margin" jaisi nahi, design ka hissa lagti hai.

```jsx
<section className="w-full bg-gray-50">          {/* full-width background */}
  <div className="container-main">               {/* content limited */}
    ...
  </div>
</section>
```

### 2. Container max-width badhao (widescreen-friendly)

```css
.container-main {
  width: min(92%, 1440px);        /* laptop/desktop */
  margin-inline: auto;
  padding-inline: clamp(1rem, 3vw, 3rem);
}

@media (min-width: 1920px) {
  .container-main { width: min(92%, 1800px); }   /* widescreen */
}

@media (min-width: 2560px) {
  .container-main { width: min(92%, 2200px); }  /* 2K/4K */
}
```

Tailwind:
```jsx
<div className="mx-auto w-[92%] max-w-[1440px] 3xl:max-w-[1800px] 4xl:max-w-[2200px] px-4 sm:px-6 lg:px-10">
```
(Tailwind config mein `3xl: '1920px'`, `4xl: '2560px'` add karo.)

### Result
| Screen | Container | Har side ki khaali jagah |
|--------|-----------|--------------------------|
| 1440px | ~1325px (92%) | chhoti, normal |
| 1920px | 1800px max    | ~60px |
| 2560px | 2200px max    | ~180px |

1920px pe margin lagbhag dikhta hi nahi, 2560px pe bhi balanced lagta hai.

## Content ke hisaab se rules

| Element | Rule |
|---------|------|
| Paragraph | Hamesha `max-width: 65ch`, container badhne par bhi nahi badhega |
| Headings | `max-width: 20–30ch` ya `text-balance` (lambi heading ek line mein faile nahi) |
| Product grid | 4 columns hi rahein (cards bade aur clear). Widescreen pe 5 columns optional (`3xl:grid-cols-5`) agar khaali jagah zyada lage |
| Images / hero banners | Container ke andar stretch hone do, ya full-bleed rakho. `aspect-ratio` ke saath, crop na ho |
| Navbar | Wahi container width jo page content ki hai (edges align rahein) |
| Text blocks | Widescreen pe 2 columns (`columns-2`) laga sakte ho, par sirf long-form content ke liye |

## Agar edge-to-edge hi chahiye
- Sirf images, hero aur grids ko stretch hone do.
- Paragraph ko `65ch` pe hi rakho (padhne ke liye zaroori).
- Side padding `clamp(1rem, 3vw, 4rem)` rakho taaki kuch bhi screen ke edge se chipke nahi.

## Do / Don't
**Do**
- Section backgrounds full-width.
- Content container `min(92%, max)` pattern se.
- Navbar aur content ek hi container width use karein.
- 1920 aur 2560 pe check karo.

**Don't**
- Poori site ko `max-width: 1200px` mein band karke background bhi limit kar dena (side mein safed patti dikhti hai).
- Container hata ke paragraph ko screen bhar faila dena.
- Alag sections ko alag max-width dena (edges align nahi hote).

## Testing Checklist
- [ ] 1920px pe side ki khaali jagah normal dikhti hai (patti jaisi nahi)
- [ ] 2560px pe site balanced hai, content ek taraf chipka nahi
- [ ] Section backgrounds edge-to-edge hain
- [ ] Navbar, hero, grid aur footer ke left/right edges ek line mein hain
- [ ] Paragraph 65ch se zyada chauda nahi
- [ ] 1440px aur laptop pe kuch nahi badla (sirf widescreen pe fark)

## AI Assistant ke liye instruction (copy-paste)
> `WIDESCREEN_MARGINS_GUIDELINES.md` follow karo. Section backgrounds full-width rakho, content ko `min(92%, 1440px)` container mein (1920px+ pe 1800px, 2560px+ pe 2200px). Navbar aur content ka container same ho. Paragraph `max-width: 65ch` rahe. Verify karo 1440, 1920, 2560 widths pe.
