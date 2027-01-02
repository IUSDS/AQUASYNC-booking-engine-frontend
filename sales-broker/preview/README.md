# Broker console preview

An interactive preview with sample data. Open [broker-console-preview.html](broker-console-preview.html) in a browser. It's one file and needs no server.

## Try these

1. **Take the tour**, top right: eight stops that follow one yacht.
2. **Book over a charter.** Calendar, Book a showing, Solenne, 14 January at 3 pm. It says why the yacht is busy and offers the next free time.
3. **Accept an offer.** Listings, Solenne, Interest. The contract dates change with the form you pick.
4. **Let a date pass.** Open the sale of Blue Meridian and press "Skip to Saturday". The sale asks for an answer and changes nothing itself.
5. **Close a sale** and see the commission move to earned.
6. **Switch person** from the initials, top right, then try to record a banked deposit as Theo, who isn't a licensed broker.

7. **See where a feature comes from.** Click a label such as "Built on Keelson" or "Stands out". A panel shows the source, what ours does differently, the catch, and what the other products describe.

Changes last until you reload or press **Start over**. **Release labels** marks parts planned for after the first release.

## Comparisons

**How it compares**, in the top bar, lists 29 features against eight products. Click one to see it in the console.

- The claims come from [our notes on five products](../knowlege/references/) and the [research findings](../plan/01-research-findings.md). They're from public pages read in December 2026; nobody has used the products.
- "Not described" means we looked and didn't see it. "Not checked" means we haven't looked.
- **Turn off Comparisons before showing this to a brokerage.** That hides the rivals' names on screen. They're still inside the file, so don't send it to a customer as it is.
- To correct a claim, edit [src/lib/compare.js](src/lib/compare.js) and rebuild.

## What's real and what isn't

- **Real:** the design, components and the rules for dates, clashes, offers and commission.
- **Made up:** every person, firm, yacht, builder and figure. Commission rates and contract dates are examples.
- **Not connected:** nothing is saved, sent, signed or published. The date is fixed at 12 January 2027.

## Rebuild it

From the repository root:

```
npx vite build -c broker/preview/vite.config.js
```

It uses the app's own components from `src/ui`, so it follows design changes there. It isn't part of the app's build.

## Photos

Five are CC0 photos from rawpixel: [superyacht](https://www.rawpixel.com/image/6033239), [sports cruiser](https://www.rawpixel.com/image/6034733), [express yacht](https://www.rawpixel.com/image/6041015), [sloop](https://www.rawpixel.com/image/6051564) and [saloon](https://www.rawpixel.com/image/6034780). The rest are the app's stock photos, credited in [src/mocks/media.js](../../src/mocks/media.js). They show similar yachts, not the made-up ones.
