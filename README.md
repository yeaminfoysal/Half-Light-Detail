# Half Light Detail: car detailing landing page

USA er car detailing business er jonno sample landing page. Vite, TypeScript ar three.js diye banano.

## Chalano

Node.js lagbe. Ei folder e terminal khule:

```powershell
npm install
npm run dev
```

Tarpor terminal e je link ta dekhabe (shadharonoto http://localhost:5173) seta browser e khulun.

Live korar jonno file banate:

```powershell
npm run build
```

Er por `dist` folder er shob file je kono hosting e upload korlei page chole.

## Kothay ki ache

| Folder / file | Ki ache |
|---|---|
| `index.html` | Page er shob section ar lekha |
| `src/data/site.ts` | Quote er price, add-on, shomoy, ZIP ar travel fee. "From $200" dhoroner price gula `index.html` e alada lekha, price bodlale dui jaygay i bodlan |
| `src/styles/` | Color, font ar layout |
| `src/scene/` | 3D gari, lamp ar "Drag to polish" |
| `src/ui/` | Quote form, before/after slider, ZIP check |
| `src/fonts/` | Bricolage Grotesque ar Instrument Sans |
| `public/img/` | Page e je image gula dekhay |
| `public/models/` | 3D gari: `car.glb` desktop er, `car-phone.glb` phone er |
| `photos/` | Truck, SUV ar interior er asol boro photo |
| `archive/` | Purono before/after image, page e lage na |
| `tools/` | Image ar model bananor script, ar test |
| `dist/` | Upload korar moto ready page |

## Asol business er jonno live korar age

- `index.html` theke `<meta name="robots" content="noindex" />` line ta muchun, na hole Google page ta dekhabe na.
- Business er nam, phone number, address, price ar review shob sample. Asol tottho boshan.
- Quote form ekhon kothao data pathay na, sudhu demo confirmation dekhay. Email ba booking system er sathe jurte hobe.
- 3D gari'r credit line footer e rakhun. Model ta Khronos CarConcept, license CC BY 4.0, tai credit dewa lagbe.
