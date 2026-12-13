# LiRa · Live Radar

**Română** · [English](README.en.md)

**Planificatorul de turnee pentru artiști și agenții din România.** Îi spui ce ai în plan, iar LiRa îți răspunde unde să cânți, când, la ce preț și cât îți rămâne după drum și taxe.

**Încearcă aplicația: [lira.tics.ro](https://lira.tics.ro)** · [Demo în 4 minute, pas cu pas](docs/demo.md)

> „Trupă rock, patru orașe în martie, fără București.”

Scrii ca unui coleg. LiRa alege orașele, serile libere, sala potrivită și prețul biletului, apoi pune totul pe hartă, pe cel mai scurt traseu.

---

## De ce există

Un turneu se planifică de obicei din instinct: orașele care îți vin în minte, o sală pe care o știi, un preț copiat de la alții. Datele care ar ajuta sunt împrăștiate pe zeci de site-uri de bilete și nimeni nu are timp să le adune.

LiRa le adună. Urmărește toată piața de bilete din România, live, și transformă ce se vinde acum în decizii pentru turneul tău.

- **40% din evenimentele țării sunt în București.** Un turneu doar în Capitală ratează restul de 60%.
- **Fiecare județ are genul lui.** Același rock care umple o sală la București poate merge mai bine în alt oraș ca primă oprire.
- **Biletul nu costă la fel peste tot.** Între județe de aceeași mărime, prețul corect diferă de până la 1,8 ori.

## Ce face

### Îți propune turneul
Alegi genul, perioada și câte orașe vrei. LiRa caută unde e cerere pentru genul tău, alege sala cu capacitatea potrivită și pune opririle în ordinea cu cei mai puțini kilometri, din București și înapoi.

### Îți ferește serile aglomerate
Dacă pe 18 martie la Cluj sunt deja două concerte rock anunțate, LiRa nu îți propune nici seara aceea, nici zilele din jurul ei. Poți cere doar vineri și sâmbătă.

### Îți spune prețul biletului
Pe fiecare tip de bilet, din ce se vinde efectiv în județul respectiv pentru evenimente ca al tău, nu din ce scrie pe afiș.

### Îți arată unde se duc banii
Motorină, cazare, diurne, chiria sălii, onorariu. Din fiecare bilet scade TVA-ul, timbrele, drepturile de autor, impozitul local pe spectacole și comisionul platformei. La final vezi câte bilete trebuie să vinzi ca să nu pierzi, pe fiecare oraș.

### Îți spune cât de sigur e
Fiecare cifră are lângă ea evenimentele din care vine și cât greșește LiRa de obicei. Pagina de acuratețe compară estimările cu ce s-a vândut până la urmă.

### Te anunță când se mișcă piața
Prețurile și locurile rămase de pe 20 de site-uri de bilete sunt citite din nou la fiecare 10 minute. Când un concert ca al tău se vinde mai repede decât de obicei, afli primul.

## Pentru cine

- **Artiști și trupe** care își organizează singuri turneele și vor să știe din timp dacă un oraș merită.
- **Manageri și agenții de booking** care lucrează cu mai mulți artiști și au nevoie de cifre pe care să le poată arăta.
- **Organizatori și promotori** care caută orașe neacoperite și seri libere pentru un gen anume.

Merge la fel de bine pentru o trupă, un artist solo, un stand-up sau o trupă de teatru.

## Ce mai găsești în aplicație

- **Artiștii mei**: profilul fiecărui artist cu publicul și concertele lui, plus alerte pe orașele care îl interesează.
- **Oportunități**: orașe și perioade unde cererea pentru un gen e mai mare decât oferta.
- **Turneele mele**: turneele salvate, pe care le poți trimite printr-un link echipei sau sălii.
- **Contactele sălilor**: direct în opririle turneului, ca să treci de la plan la telefon.
- Merge și pe telefon.

## Cum folosește AI-ul

Claude citește cererea scrisă liber în română și explică rezultatul în cuvinte. **Toate cifrele vin din calcul, nu din model.** Un text generat care conține o cifră care nu e în calcul este aruncat, iar textul scris de AI e marcat cu „(AI)”.

---

## Seturi de date folosite

- **Datele de piață tics.ro**: evenimente, prețuri și stocuri de bilete, hărți de locuri, capacitățile sălilor, genul și tipul evenimentelor, ocuparea măsurată și estimarea de vânzări pentru concerte. Sunt accesate printr-un API cu cheie și nu sunt incluse în repo.
- **Registrul public al taxelor locale pe spectacole**, pe localități.
- **OpenStreetMap**: hărțile (© OpenStreetMap contributors, ODbL).

## Biblioteci

- [`@anthropic-ai/sdk`](https://github.com/anthropics/anthropic-sdk-typescript) (MIT): apelurile către Claude.
- [Leaflet](https://leafletjs.com/) (BSD-2-Clause): harta.
- [`tsx`](https://github.com/privatenumber/tsx) (MIT), [TypeScript](https://www.typescriptlang.org/) (Apache-2.0): rularea și verificarea codului.
- Fonturi: Big Shoulders Display și Instrument Sans (SIL Open Font License), servite local.
