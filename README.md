# LiRa

**Planificator de turnee asistat de AI, pentru spectacole cu bilet din România.** Scrii ce vrei („Direcția 5, septembrie, turneu de 4 orașe”), iar LiRa propune orașele, serile de evitat, sala potrivită, prețul biletului și cât rămâne după taxe. Fiecare cifră arată de unde vine și cât greșim de obicei.

Construit la **HackStage 2026**, sâmbătă 12.12.2026, între 10:00 și 22:00.

## Pornire

```bash
cp .env.example .env    # completează DATA_DIR și, opțional, cheile
npm ci
npm start               # http://localhost:3078
```

Fără chei, aplicația merge pe fișierul de date local (`DATA_DIR`), iar cererea e citită cu reguli, fără Claude.

## Declarații (Art. 5.2 din regulamentul HackStage)

### Seturi de date folosite (nu fac parte din proiect)

- **Datele de piață tics.ro**: evenimente, prețuri și stocuri de bilete, hărți de locuri, capacitățile sălilor, genul și tipul evenimentelor (clasificatorul tics.ro), ocuparea măsurată, estimarea de vânzări pentru concerte și raportul ei de test. Sunt accesate printr-un API cu o cheie dată echipei pentru eveniment și nu sunt incluse în repo.
- **Registrul public al taxelor locale pe spectacole**, pe localități (fișier de date local, nu e inclus în repo).
- **OpenStreetMap**: hărțile (© OpenStreetMap contributors, ODbL).

### Biblioteci

- [`@anthropic-ai/sdk`](https://github.com/anthropics/anthropic-sdk-typescript) (MIT): apelurile către Claude.
- [Leaflet](https://leafletjs.com/) (BSD-2-Clause): harta.
- [`tsx`](https://github.com/privatenumber/tsx) (MIT), [TypeScript](https://www.typescriptlang.org/) (Apache-2.0): rularea și verificarea codului.
- Fonturi: Big Shoulders Display și Instrument Sans (SIL Open Font License), servite local.

### Partea asistată de AI

- **Codul** e scris cu ajutorul **Claude Code**. Commit-urile asistate au linia `Co-Authored-By: Claude`.
- **În aplicație**, Claude citește întrebarea scrisă liber în română și reformulează explicația. **Toate cifrele vin din motorul de calcul.** Un text generat care conține o cifră care nu e în calcul este aruncat. Textul scris de AI e marcat cu „(AI)”.

## Securitate

Repo-ul e public. Cheile și datele stau doar în `.env` și în `DATA_DIR`, niciodată în repo. Un hook (`scripts/check-secrets.mjs`) oprește orice commit care conține o cheie, o valoare din `.env` sau un fișier de date. CI-ul verifică același lucru pe tot istoricul.

## Cronologia celor 12 ore

Se completează la final.
