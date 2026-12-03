# Third-party notices

Arbor Ledger's frontend includes interface components copied from open-source libraries and then adapted. Each copied
component lives under `frontend/src/components/vendor/` and starts with a header that names its source, its licence and
what was changed. The styles those components need were copied too: they live in `frontend/src/styles/vendor-*.css`, one
stylesheet per library, and each names its source in its header. The licences below apply to all of these files.

| Files | Source | Licence |
|---|---|---|
| `components/vendor/reactbits/`, `styles/vendor-reactbits.css` | React Bits by David Haz, <https://reactbits.dev> (github.com/DavidHDev/react-bits) | MIT + Commons Clause, full text below |
| `components/vendor/magicui/`, `styles/vendor-magicui.css` | Magic UI, <https://magicui.design> (github.com/magicuidesign/magicui) | MIT, full text below |
| `components/vendor/uiverse/`, `styles/vendor-uiverse.css` | Elements from Uiverse.io (github.com/uiverse-io/galaxy), re-implemented; each file credits its author | MIT, full text below |
| `components/vendor/registry/`, `styles/vendor-registry.css` | Components listed on 21st.dev, taken from their authors' own open registries: shadcn/ui (ui.shadcn.com), Aceternity UI (ui.aceternity.com), Motion Primitives (motion-primitives.com), Prompt Kit (prompt-kit.com), Kokonut UI (kokonutui.com), Kibo UI (kibo-ui.com), Origin UI (originui.com) | MIT, as published by each library; each file, and each block of the stylesheet, names its library |

Paths are relative to `frontend/src/`.

The React Bits licence allows using the components inside an application such as this one. It does not allow selling,
sublicensing or redistributing the components themselves, alone or as a library.

---

## React Bits

MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**

The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. **You may not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a ported version.**

What you make with the tools is yours to use. You can use exported code, images, videos, and audio files in any personal or commercial application, website, or product, including paid ones. **You may not sell or redistribute the exports on their own, either individually or as the product itself, such as a sound, texture, background, or template pack.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## Magic UI

MIT License

Copyright (c) Magic UI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## Uiverse

MIT License

Copyright (c) 2023 Uiverse.io

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## Components listed on 21st.dev

The files in `frontend/src/components/vendor/registry/`, and the styles in `frontend/src/styles/vendor-registry.css`,
come from shadcn/ui, Aceternity UI, Motion Primitives, Prompt Kit, Kokonut UI, Kibo UI and Origin UI, each published
under the MIT licence by its authors. The MIT licence grants, to any person obtaining a copy of the software, the right
to use, copy, modify, merge, publish, distribute, sublicense and sell it, provided the copyright notice and the
permission notice are included, and provides the software "as is", without warranty of any kind. See each library's
repository for its copyright line and the full text.
