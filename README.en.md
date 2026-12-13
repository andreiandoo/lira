# LiRa · Live Radar

[Română](README.md) · **English**

**The tour planner for artists and agencies in Romania.** Tell it what you have in mind, and LiRa tells you where to play, when, at what price, and how much you keep after travel and taxes.

**Try the app: [lira.tics.ro](https://lira.tics.ro)** · [The 4-minute demo, step by step (in Romanian)](docs/demo.md)

> "Rock band, four cities in March, no Bucharest."

You write it the way you'd say it to a colleague. LiRa picks the cities, the free nights, the right venue and the ticket price, then puts everything on a map along the shortest route.

---

## Why it exists

Tours are usually planned on instinct: the cities that come to mind, a venue you already know, a price copied from someone else. The data that would help is scattered across dozens of ticketing sites, and nobody has time to pull it together.

LiRa pulls it together. It follows the whole Romanian ticket market, live, and turns what is selling right now into decisions for your tour.

- **40% of the country's events happen in Bucharest.** A tour that stays in the capital misses the other 60%.
- **Every county has its own genre.** The same rock that fills a hall in Bucharest may do better in another city as the first stop.
- **Tickets don't cost the same everywhere.** Between counties of the same size, the right price can differ by up to 1.8×.

## What it does

### Proposes the tour
Pick the genre, the period and how many cities you want. LiRa looks for demand for your genre, picks a venue with the right capacity and orders the stops for the fewest kilometres, from Bucharest and back.

### Keeps you off crowded nights
If Cluj already has two rock concerts announced on 18 March, LiRa won't suggest that night or the days around it. You can also ask for Fridays and Saturdays only.

### Tells you the ticket price
For each ticket type, based on what actually sells in that county for events like yours, not on what the poster says.

### Shows where the money goes
Fuel, rooms, per diems, venue rent, artist fee. From every ticket it takes out VAT, stamp duties, copyright fees, the local show tax and the platform commission. In the end you see how many tickets you need to sell to break even, city by city.

### Tells you how sure it is
Every figure comes with the events it is based on and LiRa's typical error. The accuracy page compares its estimates with what was actually sold.

### Alerts you when the market moves
Prices and remaining seats from 20 ticketing sites are read again every 10 minutes. When a concert like yours sells faster than usual, you are the first to know.

## Who it's for

- **Artists and bands** who book their own tours and want to know early whether a city is worth it.
- **Managers and booking agencies** who work with several artists and need numbers they can show.
- **Organizers and promoters** looking for uncovered cities and free nights for a given genre.

It works just as well for a band, a solo artist, a stand-up comedian or a theatre company.

## What else is in the app

- **My artists**: each artist's profile with their audience and concerts, plus alerts for the cities they care about.
- **Opportunities**: cities and periods where demand for a genre is higher than supply.
- **My tours**: saved tours you can send to your team or to the venue with a link.
- **Venue contacts**: right in the tour stops, so you can go from plan to phone call.
- It works on mobile too.

## How it uses AI

Claude reads the request written freely in Romanian and explains the result in words. **All figures come from the calculation, not from the model.** Generated text that contains a figure not found in the calculation is thrown away, and AI-written text is marked "(AI)".

---

## Datasets used

- **tics.ro market data**: events, ticket prices and stock, seat maps, venue capacities, event genre and type, measured occupancy and the sales estimate for concerts. Accessed through an API with a key and not included in the repo.
- **The public register of local show taxes**, by locality.
- **OpenStreetMap**: the maps (© OpenStreetMap contributors, ODbL).

## Libraries

- [`@anthropic-ai/sdk`](https://github.com/anthropics/anthropic-sdk-typescript) (MIT): calls to Claude.
- [Leaflet](https://leafletjs.com/) (BSD-2-Clause): the map.
- [`tsx`](https://github.com/privatenumber/tsx) (MIT), [TypeScript](https://www.typescriptlang.org/) (Apache-2.0): running and type-checking the code.
- Fonts: Big Shoulders Display and Instrument Sans (SIL Open Font License), served locally.
