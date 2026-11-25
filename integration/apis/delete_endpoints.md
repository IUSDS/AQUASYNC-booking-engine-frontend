**\# Aquasync DELETE Endpoints**

All 42 \`DELETE\` endpoints, explained one by one. For each: **\*\*what it is for → what it checks before deleting → what goes with it → what to do instead → cURL → response\*\***.

\> **\*\*About the responses.\*\*** Unlike \`report.md\`, these were **\*\*not captured from live runs\*\***. They are exactly what the code returns, written out with your sample ids. Counts inside refusal examples are illustrative. When you test an endpoint, paste your real response over the example.

**\#\# Contents**

\- \[How delete works in this API\](\#how-delete-works-in-this-api)  
\- \[The responses you will see\](\#the-responses-you-will-see)  
\- \[Quick reference (all 42\)\](\#quick-reference-all-42)  
\- \[Catalog: regions, fleets, categories, marinas, amenities\](\#catalog-regions-fleets-categories-marinas-amenities) (1–5)  
\- \[Yachts and their paperwork\](\#yachts-and-their-paperwork) (6–10)  
\- \[Resources\](\#resources) (11–12)  
\- \[Tour types, variants, offerings, pickup points\](\#tour-types-variants-offerings-pickup-points) (13–17)  
\- \[Departures, schedules, blackouts, maintenance, holds\](\#departures-schedules-blackouts-maintenance-holds) (18–22)  
\- \[Crew\](\#crew) (23–29)  
\- \[Pricing and policies\](\#pricing-and-policies) (30–37)  
\- \[Add-ons and documents\](\#add-ons-and-documents) (38–41)  
\- \[Customers\](\#customers) (42)  
\- \[What has no delete endpoint\](\#what-has-no-delete-endpoint-on-purpose)  
\- \[How to test these safely\](\#how-to-test-these-safely)

**\---**

**\# How delete works in this API**

**\*\*Rule of thumb: history is never erased.\*\*** Anything a booking, payment, quote or invoice line points at is *\*archived\** or *\*retired\**, not deleted. A \`DELETE\` exists mainly to remove a row **\*\*created by mistake\*\*** that nothing has used yet. The moment something points at the row, the delete is refused and the response tells you what is using it and what to do instead.

There are three kinds of \`DELETE\` here:

\| Kind \| What happens \| Example \|  
\|---\|---\|---\|  
\| **\*\*A. Guarded delete\*\*** \| The row is **\*\*permanently deleted only if nothing uses it\*\***. Otherwise \`409\` with the counts. Some also require a status (for example "draft only"). \| yachts, customers, rate cards, regions \|  
\| **\*\*B. Plain delete\*\*** \| The row is configuration with no history, so it is **\*\*deleted outright\*\*** (after checking it exists and belongs to your company). \| crew requirements, resource requirements, blackouts, crew leave \|  
\| **\*\*C. "Delete" that keeps the row\*\*** \| The endpoint is a \`DELETE\`, but it **\*\*does not erase anything\*\***: it archives, releases or detaches, and returns the row so you can see that. \| releasing a crew assignment, detaching an add-on, releasing a hold, removing only a file \|

**\#\# Rules shared by every endpoint**

\- **\*\*Headers.\*\*** \`X-Company-Id\` is required (without it: \`401\`). \`X-Actor-Id\` is optional; where the endpoint takes it, it is recorded in the audit log.  
\- **\*\*Tenant isolation.\*\*** An id from **\*\*another company\*\*** answers \`404 NOT\_FOUND\`, exactly like an id that does not exist. The API never confirms that an id exists somewhere else.  
\- **\*\*The order a guarded delete runs in.\*\*** It locks the row, counts everything pointing at it (with a locking read so nothing can start pointing at it mid-delete), and only then removes its *\*parts\** and the row. A database foreign key that the counts did not list still refuses, as a \`409\`, never a \`500\`.  
\- **\*\*Parts go with the row; references block it.\*\*** A *\*part\** is something that only exists as part of the row (a yacht's specification, a fleet's extra regions). Each endpoint below lists its parts. Anything else pointing at the row is a *\*reference\** and blocks the delete.  
\- **\*\*Audit trail.\*\*** Every guarded delete (kind A) writes one line to the \`aquasync.audit\` log: the company, the actor, the table, the id and the full row exactly as it was.  
\- **\*\*Searches stay correct.\*\*** Deleting something that changes what can be sold (an offering, a departure, a resource requirement, a maintenance window) also clears the cached searches it affected.  
\- **\*\*Every refusal ends with the way out\*\***: "Archive it instead (PATCH …)".

**\---**

**\# The responses you will see**

**\#\#\# Deleted: \`200\`**  
Guarded deletes (kind A) return:

\`\`\`json  
{  
  "deleted": true,  
  "id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7"  
}  
\`\`\`

A few older endpoints return the id differently (\`{"deleted": "\<id\>"}\`); each section says which.

**\#\#\# Not found: \`404\`**  
Wrong id, or an id from another company.

\`\`\`json  
{  
  "detail": {  
    "status": 404,  
    "code": "NOT\_FOUND",  
    "detail": "Yacht not found."  
  }  
}  
\`\`\`

**\#\#\# Refused because something uses it: \`409\`**  
The \`detail\` text lists each reason with its count. The same counts are repeated as top-level keys so a screen can show them.

\`\`\`json  
{  
  "detail": {  
    "status": 409,  
    "code": "CATALOG\_CONFLICT",  
    "detail": "This yacht is still in use: 2 offerings, 3 bookings. Retire it instead (PATCH /admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7 with status: retired); its history stays readable.",  
    "offerings": 2,  
    "bookings": 3  
  }  
}  
\`\`\`

The \`code\` depends on the area: \`CATALOG\_CONFLICT\`, \`PRICING\_CONFLICT\`, \`CREW\_CONFLICT\`, \`DOCUMENT\_CONFLICT\`, \`CUSTOMER\_CONFLICT\`, \`SCHEDULE\_CONFLICT\`, \`MAINTENANCE\_CONFLICT\` or \`SLOT\_HAS\_COMMITMENTS\`. Each section names its own.

**\#\#\# Refused because of its status: \`409\`**  
Some rows may only be deleted while still in an early status (for example a yacht only while it is \`draft\`).

\`\`\`json  
{  
  "detail": {  
    "status": 409,  
    "code": "CATALOG\_CONFLICT",  
    "detail": "Only a draft yacht can be deleted; this one is active. Retire it instead (PATCH /admin/yachts/\<id\> with status: retired); its history stays readable.",  
    "current\_status": "active"  
  }  
}  
\`\`\`

**\---**

**\# Quick reference (all 42\)**

Kind: **\*\*A\*\*** guarded delete · **\*\*B\*\*** plain delete · **\*\*C\*\*** keeps the row.

\| \# \| Endpoint \| Kind \| Refused when / rule \| \`409\` code \|  
\|---\|---\|---\|---\|---\|  
\| 1 \| \`DELETE /admin/regions/{region\_id}\` \| A \| any fleet, yacht, marina, pickup point or resource uses it \| CATALOG\_CONFLICT \|  
\| 2 \| \`DELETE /admin/fleets/{fleet\_id}\` \| A \| any yacht is in it \| CATALOG\_CONFLICT \|  
\| 3 \| \`DELETE /admin/yacht-categories/{category\_id}\` \| A \| a yacht is in it, or a tour type lists it as eligible \| CATALOG\_CONFLICT \|  
\| 4 \| \`DELETE /admin/marinas/{marina\_id}\` \| A \| a yacht or fleet's home, an offering's departure point, or a yacht's marina list \| CATALOG\_CONFLICT \|  
\| 5 \| \`DELETE /admin/amenities/{amenity\_id}\` \| A \| any yacht has it ticked \| CATALOG\_CONFLICT \|  
\| 6 \| \`DELETE /admin/yachts/{yacht\_id}\` \| A \| not **\*\*draft\*\***, or sold, scheduled, crewed, maintained, photographed or used by a resource \| CATALOG\_CONFLICT \|  
\| 7 \| \`DELETE /admin/yachts/{yacht\_id}/documents/{document\_id}\` \| B \| document not on that yacht \| CATALOG\_CONFLICT \|  
\| 8 \| \`DELETE /admin/yachts/{yacht\_id}/maintenance-logs/{log\_id}\` \| B \| log not on that yacht \| CATALOG\_CONFLICT \|  
\| 9 \| \`DELETE /admin/yacht-documents/{document\_id}/file\` \| C \| no file attached \| (400) \|  
\| 10 \| \`DELETE /admin/yacht-media/{media\_id}\` \| B \| never \| n/a \|  
\| 11 \| \`DELETE /admin/resources/{resource\_id}\` \| A \| a requirement, add-on or assignment names it \| CATALOG\_CONFLICT \|  
\| 12 \| \`DELETE /admin/resource-requirements/{requirement\_id}\` \| B \| never \| n/a \|  
\| 13 \| \`DELETE /admin/tour-types/{tour\_type\_id}\` \| A \| not **\*\*draft\*\***, or sold, scheduled, priced or required \| CATALOG\_CONFLICT \|  
\| 14 \| \`DELETE /admin/tour-type-variants/{variant\_id}\` \| B\* \| a departure, template or rate-card entry names it \| CATALOG\_CONFLICT \|  
\| 15 \| \`DELETE /admin/tour-type-media/{media\_id}\` \| B \| never \| n/a \|  
\| 16 \| \`DELETE /admin/offerings/{offering\_id}\` \| A \| not **\*\*draft\*\***, or scheduled, booked, quoted, priced or required \| CATALOG\_CONFLICT \|  
\| 17 \| \`DELETE /admin/pickup-locations/{pickup\_location\_id}\` \| A \| a booking or quote uses it \| CATALOG\_CONFLICT \|  
\| 18 \| \`DELETE /admin/availabilities/{availability\_id}\` \| A \| a booking, hold or vessel reservation is on it \| SLOT\_HAS\_COMMITMENTS \|  
\| 19 \| \`DELETE /admin/schedule-templates/{template\_id}\` \| A \| it generated a departure or has any run recorded \| SCHEDULE\_CONFLICT \|  
\| 20 \| \`DELETE /admin/blackouts/{blackout\_id}\` \| B \| never \| n/a \|  
\| 21 \| \`DELETE /admin/maintenance-windows/{window\_id}\` \| A \| not **\*\*planned\*\***, or a log names it \| MAINTENANCE\_CONFLICT \|  
\| 22 \| \`DELETE /holds/{hold\_token}\` \| C \| never (releasing a dead hold is a no-op) \| n/a \|  
\| 23 \| \`DELETE /admin/crew/{crew\_member\_id}\` \| A \| any assignment names them \| CREW\_CONFLICT \|  
\| 24 \| \`DELETE /admin/crew/{crew\_member\_id}/certifications/{certification\_id}\` \| B \| never \| n/a \|  
\| 25 \| \`DELETE /admin/crew-certifications/{certification\_id}/file\` \| C \| no file attached \| (400) \|  
\| 26 \| \`DELETE /admin/crew/{crew\_member\_id}/yachts/{yacht\_id}\` \| B \| qualification does not exist (404) \| n/a \|  
\| 27 \| \`DELETE /admin/crew/{crew\_member\_id}/unavailability/{block\_id}\` \| B \| never \| n/a \|  
\| 28 \| \`DELETE /admin/crew-requirements/{requirement\_id}\` \| B \| never \| n/a \|  
\| 29 \| \`DELETE /admin/bookings/{booking\_id}/assignments/{assignment\_id}\` \| C \| assignment cannot move to *\*released\** from its status \| CREW\_CONFLICT \|  
\| 30 \| \`DELETE /admin/seasons/{season\_id}\` \| A \| a price entry, fleet or stored quote names it \| PRICING\_CONFLICT \|  
\| 31 \| \`DELETE /admin/rate-cards/{rate\_card\_id}\` \| A \| not **\*\*draft\*\***, or a stored quote was priced from it \| PRICING\_CONFLICT \|  
\| 32 \| \`DELETE /admin/rate-card-entries/{entry\_id}\` \| A \| its card is not **\*\*draft\*\***, or a stored quote used it \| PRICING\_CONFLICT \|  
\| 33 \| \`DELETE /admin/fees/{fee\_id}\` \| A \| any quote or booking in its scope since it began \| PRICING\_CONFLICT \|  
\| 34 \| \`DELETE /admin/taxes/{tax\_id}\` \| A \| any quote or booking in its scope since it began \| PRICING\_CONFLICT \|  
\| 35 \| \`DELETE /admin/discounts/{discount\_id}\` \| A \| any quote or booking in its scope since it began \| PRICING\_CONFLICT \|  
\| 36 \| \`DELETE /admin/deposit-policies/{policy\_id}\` \| A \| attached to a tour type, offering, quote, company default, or frozen into a booking \| PRICING\_CONFLICT \|  
\| 37 \| \`DELETE /admin/cancellation-policies/{policy\_id}\` \| A \| same as deposit policies \| PRICING\_CONFLICT \|  
\| 38 \| \`DELETE /admin/catalog/add-ons/{add\_on\_id}\` \| A \| not **\*\*draft\*\***, any attachment, or a stored quote selected it \| CATALOG\_CONFLICT \|  
\| 39 \| \`DELETE /admin/catalog/tour-types/{tour\_type\_id}/add-ons/{add\_on\_id}\` \| C \| never (idempotent archive) \| n/a \|  
\| 40 \| \`DELETE /admin/document-templates/{template\_id}\` \| A \| not **\*\*draft\*\***, attached, or rendered onto a booking \| DOCUMENT\_CONFLICT \|  
\| 41 \| \`DELETE /admin/catalog/tour-types/{tour\_type\_id}/documents/{template\_id}\` \| C \| never (idempotent archive) \| n/a \|  
\| 42 \| \`DELETE /customers/{customer\_id}\` \| A \| any booking, quote, payment or credit note \| CUSTOMER\_CONFLICT \|

\\\* A variant is configuration, not history, so it deletes outright, but is refused while something still names it.

\> Endpoints 7, 8, 18 and 25 are **\*\*new\*\*** (added with the edit/delete work). Endpoint 9 (\`DELETE …/file\` for yacht documents) existed before; 25 is its twin for captain certificates.

**\---**

**\# Catalog: regions, fleets, categories, marinas, amenities**

**\#\# 1\. \`DELETE /admin/regions/{region\_id}\`**

**\*\*What it is for.\*\*** Remove an operating area that was created by mistake.

**\*\*Checks (kind A).\*\*** Refused if **\*\*anything\*\*** points at the region: yachts, fleets, marinas, pickup locations, resources, and (since the multi-region change) the extra-region lists of fleets, yachts and resources.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/regions/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/regions/\<region\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<region\_id\>"}\`. Refused: \`409 CATALOG\_CONFLICT\`, e.g. \`"This region is still in use: 3 yachts, 1 marinas. Archive it instead (PATCH /admin/regions/\<id\> with status: archived)."\` with keys \`yachts\`, \`marinas\`, and so on.

**\---**

**\#\# 2\. \`DELETE /admin/fleets/{fleet\_id}\`**

**\*\*What it is for.\*\*** Remove an empty fleet.

**\*\*Checks (kind A).\*\*** Refused while **\*\*any yacht\*\*** is in the fleet. Yachts are reassigned, never orphaned.  
**\*\*Goes with it.\*\*** The fleet's extra-region list.  
**\*\*Instead.\*\*** Move its yachts to another fleet first, or archive the fleet once it is empty.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/fleets/\<fleet\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<fleet\_id\>"}\`. Refused: \`409\` with key \`yachts\`.

**\---**

**\#\# 3\. \`DELETE /admin/yacht-categories/{category\_id}\`**

**\*\*What it is for.\*\*** Remove a hull category nobody uses.

**\*\*Checks (kind A).\*\*** Refused while a yacht is in the category **\*\*or\*\*** a tour type lists it as an eligible category.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/yacht-categories/{id}\` with \`{"status":"archived"}\`. The yachts in it keep it.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-categories/\<category\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<category\_id\>"}\`. Refused: \`409\` with keys \`yachts\` and/or \`tour\_types\`.

**\---**

**\#\# 4\. \`DELETE /admin/marinas/{marina\_id}\`**

**\*\*What it is for.\*\*** Remove a marina nothing uses.

**\*\*Checks (kind A).\*\*** Refused if the marina is a **\*\*yacht's home\*\***, a **\*\*fleet's home\*\***, an **\*\*offering's departure point\*\***, or is on a yacht's list of marinas.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Archive it. What points at it keeps pointing at it.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/marinas/\<marina\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<marina\_id\>"}\`. Refused: \`409\` with keys \`yachts\`, \`fleets\`, \`offerings\`, \`yacht\_marinas\`.

**\---**

**\#\# 5\. \`DELETE /admin/amenities/{amenity\_id}\`**

**\*\*What it is for.\*\*** Remove an amenity (for example "Paddleboards") no yacht lists.

**\*\*Checks (kind A).\*\*** Refused while **\*\*any yacht has it ticked\*\***.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Archive it; the yachts that list it keep it.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/amenities/\<amenity\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<amenity\_id\>"}\`. Refused: \`409\` with key \`yachts\`.

**\---**

**\# Yachts and their paperwork**

**\#\# 6\. \`DELETE /admin/yachts/{yacht\_id}\`**

**\*\*What it is for.\*\*** Remove a **\*\*draft\*\*** hull that was created by mistake and has never been used.

**\*\*Checks (kind A).\*\***  
1\. The yacht must still be **\*\*\`draft\`\*\***. An active or retired yacht is refused (\`current\_status\` is returned).  
2\. Refused if it has **\*\*any\*\***: offerings, departures, bookings, vessel reservations, blackouts, maintenance windows, maintenance logs, documents (certificates), photos, crew qualifications, crew requirements scoped to it, or a **\*\*resource limited to this yacht\*\***.

**\*\*Goes with it (parts).\*\*** Its specification, amenity ticks, extra regions and extra marinas.  
**\*\*Why a resource blocks it.\*\*** A resource limited to this one hull would silently become company-wide if the link vanished, so the link refuses instead.  
**\*\*Instead.\*\*** Retire it: \`PATCH /admin/yachts/{id}\` with \`{"status":"retired"}\`. Its history stays readable.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response (deleted):\*\*** \`200\` \`{"deleted": true, "id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7"}\`.

**\*\*Response (refused: not a draft):\*\*** \`409 CATALOG\_CONFLICT\`, \`"Only a draft yacht can be deleted; this one is active. Retire it instead (PATCH /admin/yachts/\<id\> with status: retired); its history stays readable."\`, \`current\_status: "active"\`.

**\*\*Response (refused: in use):\*\*** \`409 CATALOG\_CONFLICT\`, \`"This yacht is still in use: 2 offerings, 9 bookings. …"\`, with keys \`offerings\`, \`bookings\`, and so on (also \`departures\`, \`vessel\_reservations\`, \`blackouts\`, \`maintenance\_windows\`, \`maintenance\_logs\`, \`documents\`, \`photos\`, \`crew\_qualifications\`, \`resource\_yachts\`, \`crew\_requirements\`).

**\---**

**\#\# 7\. \`DELETE /admin/yachts/{yacht\_id}/documents/{document\_id}\`** *\*(new)\**

**\*\*What it is for.\*\*** Remove a certificate (insurance, registration, and so on) that was recorded against the wrong yacht or recorded twice.

**\*\*Checks (kind B).\*\*** The document must belong to **\*\*that yacht\*\*** in your company (otherwise \`404\`). Nothing points at a document, so nothing else blocks it.  
**\*\*Goes with it.\*\*** The **\*\*uploaded file\*\*** in storage is removed too (best effort; the response says whether it was).  
**\*\*Instead.\*\*** To drop only the scan and keep the record, use endpoint 9\.  
**\*\*Audit.\*\*** Written to the audit log (the delete helper is shared).

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/\<yacht\_id\>/documents/\<document\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\`

\`\`\`json  
{  
  "deleted": true,  
  "id": "\<document\_id\>",  
  "file\_removed": true  
}  
\`\`\`

\`file\_removed\` is \`false\` when the document had no uploaded file. Wrong yacht in the path: \`404 NOT\_FOUND\`, \`"Yacht document not found."\`.

**\---**

**\#\# 8\. \`DELETE /admin/yachts/{yacht\_id}/maintenance-logs/{log\_id}\`** *\*(new)\**

**\*\*What it is for.\*\*** Remove a service entry that was made in error.

**\*\*Checks (kind B).\*\*** The log must belong to **\*\*that yacht\*\*** in your company (otherwise \`404\`). Nothing points at a log.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** To correct rather than remove it, \`PATCH\` the same path.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/\<yacht\_id\>/maintenance-logs/\<log\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<log\_id\>"}\`. Wrong yacht: \`404 NOT\_FOUND\`, \`"Maintenance log not found."\`.

**\---**

**\#\# 9\. \`DELETE /admin/yacht-documents/{document\_id}/file\`**

**\*\*What it is for.\*\*** Remove **\*\*only the uploaded scan\*\*** of a certificate and keep the record (kind, reference, expiry).

**\*\*Checks (kind C).\*\*** The document must have a file; otherwise \`400 VALIDATION\_FAILED\` \`"This document has no file to remove."\`.  
**\*\*What happens.\*\*** The pointer is cleared first, then the stored object is discarded (best effort). A cleared pointer with the file still in storage costs only space; the reverse would be a broken download.  
**\*\*Why keep the record.\*\*** An expired certificate is history, and the expiry sweep needs the row to know what the hull once held.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-documents/\<document\_id\>/file' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\`

\`\`\`json  
{  
  "id": "\<document\_id\>",  
  "has\_file": false,  
  "object\_removed": true  
}  
\`\`\`

**\---**

**\#\# 10\. \`DELETE /admin/yacht-media/{media\_id}\`**

**\*\*What it is for.\*\*** Remove a yacht photo.

**\*\*Checks (kind B).\*\*** Only that the photo exists in your company.  
**\*\*What happens.\*\*** The row is deleted first, then the stored file (best effort). **\*\*If it was the hero image, the next photo in the gallery becomes the hero\*\***, so a yacht with photos never ends up with no hero.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-media/\<media\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\`

\`\`\`json  
{  
  "id": "\<media\_id\>",  
  "deleted": true,  
  "object\_removed": true  
}  
\`\`\`

\`object\_removed: false\` is not a failure: the photo is gone either way, and the file is left for the orphan sweep.

**\---**

**\# Resources**

**\#\# 11\. \`DELETE /admin/resources/{resource\_id}\`**

**\*\*What it is for.\*\*** Remove a resource (e-foil, paddleboard, jet ski…) nothing requires.

**\*\*Checks (kind A).\*\*** Refused while a **\*\*resource requirement\*\***, an **\*\*add-on\*\*** or a crew/resource **\*\*assignment\*\*** names it.  
**\*\*Goes with it (parts).\*\*** Its region list and its yacht list (the multi-region/multi-yacht links).  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/resources/{id}\` with \`{"status":"archived"}\`. Archiving reports the offerings that stop selling and cancels nothing.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/resources/\<resource\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<resource\_id\>"}\`. Refused: \`409 CATALOG\_CONFLICT\` with keys \`resource\_requirements\`, \`add\_ons\`, \`assignments\`.

**\---**

**\#\# 12\. \`DELETE /admin/resource-requirements/{requirement\_id}\`**

**\*\*What it is for.\*\*** Stop a tour type or offering from requiring a resource.

**\*\*Checks (kind B).\*\*** Only that the requirement exists in your company. It carries no history of its own, so it is deleted rather than archived.  
**\*\*What happens.\*\*** The cached searches of every offering that needed the resource are cleared, so availability reflects the change immediately.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/resource-requirements/\<requirement\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": "\<requirement\_id\>"}\` (note: the id is the value, not \`true\`).

**\---**

**\# Tour types, variants, offerings, pickup points**

**\#\# 13\. \`DELETE /admin/tour-types/{tour\_type\_id}\`**

**\*\*What it is for.\*\*** Remove a **\*\*draft\*\*** experience that nothing sells.

**\*\*Checks (kind A).\*\***  
1\. Must be **\*\*\`draft\`\*\***.  
2\. Refused if it has any: offerings, departures, bookings, quotes, rate cards, resource requirements, photos, crew requirements, fee or tax rules scoped to it, or a discount restricted to it.

**\*\*Goes with it (parts).\*\*** Its variants, add-on attachments and document attachments.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/tour-types/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-types/\<tour\_type\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<tour\_type\_id\>"}\`. Refused: \`409 CATALOG\_CONFLICT\` (\`current\_status\` if not a draft, or counts per reason).

**\---**

**\#\# 14\. \`DELETE /admin/tour-type-variants/{variant\_id}\`**

**\*\*What it is for.\*\*** Remove a length option ("4 hours", "6 hours") of an experience.

**\*\*Checks (kind B\\\*).\*\*** Refused while a **\*\*departure\*\***, a **\*\*schedule template\*\*** or a **\*\*rate-card entry\*\*** still names it. A departure whose variant no longer exists would price against a rule nobody can find.  
**\*\*Goes with it.\*\*** Nothing.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-type-variants/\<variant\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<variant\_id\>"}\`. Refused: \`409 CATALOG\_CONFLICT\`, \`"This variant is still in use: 4 departures, 1 templates. Re-point or remove those first …"\` with keys \`departures\`, \`templates\`, \`rate\_card\_entries\`.

**\---**

**\#\# 15\. \`DELETE /admin/tour-type-media/{media\_id}\`**

**\*\*What it is for.\*\*** Remove a tour type photo.

**\*\*Checks (kind B).\*\*** That it exists in your company. Same behaviour as endpoint 10: the next photo becomes the hero if this one was, and the stored file is removed after the row.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/tour-type-media/\<media\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"id": "\<media\_id\>", "deleted": true, "object\_removed": true}\`.

**\---**

**\#\# 16\. \`DELETE /admin/offerings/{offering\_id}\`**

**\*\*What it is for.\*\*** Remove a **\*\*draft\*\*** pairing (one yacht \+ one tour type) that nothing has used.

**\*\*Checks (kind A).\*\***  
1\. Must be **\*\*\`draft\`\*\***.  
2\. Refused if it has any: departures, schedule templates, bookings, quotes, rate cards, resource requirements, crew requirements, or fee/tax rules scoped to it.

**\*\*Goes with it.\*\*** Nothing. Its cached searches are cleared after the delete.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/offerings/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/offerings/\<offering\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<offering\_id\>"}\`. Refused: \`409 CATALOG\_CONFLICT\`.

**\---**

**\#\# 17\. \`DELETE /admin/pickup-locations/{pickup\_location\_id}\`**

**\*\*What it is for.\*\*** Remove a guest pickup point nobody used.

**\*\*Checks (kind A).\*\*** Refused if any **\*\*booking\*\*** or **\*\*quote\*\*** uses it.  
**\*\*Instead.\*\*** Deactivate it: \`PATCH /admin/pickup-locations/{id}\` with \`{"is\_active": false}\`. The bookings that use it keep it.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/pickup-locations/\<pickup\_location\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<pickup\_location\_id\>"}\`. Refused: \`409\` with keys \`bookings\`, \`quotes\`.

**\---**

**\# Departures, schedules, blackouts, maintenance, holds**

**\#\# 18\. \`DELETE /admin/availabilities/{availability\_id}\`** *\*(new)\**

**\*\*What it is for.\*\*** Remove a **\*\*departure created by mistake\*\***, for example after generating the wrong schedule.

**\*\*Checks (kind A).\*\*** Refused with the counts the moment a **\*\*booking\*\***, a **\*\*hold\*\*** or a **\*\*vessel reservation\*\*** points at it.  
**\*\*Goes with it.\*\*** Nothing. The offering's cached searches are cleared.  
**\*\*Instead.\*\*** Close it: \`PATCH /admin/availabilities/{id}\` with \`{"status":"closed"}\`. What is booked on it keeps its record.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/availabilities/\<availability\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response (deleted):\*\*** \`200\` \`{"deleted": true, "id": "\<availability\_id\>"}\`.

**\*\*Response (refused):\*\*** \`409\`

\`\`\`json  
{  
  "detail": {  
    "status": 409,  
    "code": "SLOT\_HAS\_COMMITMENTS",  
    "detail": "This departure is still in use: 2 bookings. Close it instead (PATCH /admin/availabilities/\<id\> with status: closed); what is booked on it keeps its record.",  
    "bookings": 2  
  }  
}  
\`\`\`

**\---**

**\#\# 19\. \`DELETE /admin/schedule-templates/{template\_id}\`**

**\*\*What it is for.\*\*** Remove a recurring schedule that **\*\*never ran\*\***.

**\*\*Checks (kind A).\*\*** Refused once it has **\*\*generated a departure\*\*** or **\*\*recorded a generation run\*\***. Dry-run previews count, because a preview someone acted on is part of the audit trail.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Pause or archive it: \`PATCH /admin/schedule-templates/{id}\` with \`{"status":"paused"}\` or \`"archived"\`. Neither removes a departure.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/schedule-templates/\<template\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<template\_id\>"}\`. Refused: \`409 SCHEDULE\_CONFLICT\` with keys \`departures\`, \`generation\_runs\`.

**\---**

**\#\# 20\. \`DELETE /admin/blackouts/{blackout\_id}\`**

**\*\*What it is for.\*\*** Lift a blackout. **\*\*Removing it restores bookability immediately\*\*** for the days it covered.

**\*\*Checks (kind B).\*\*** Only that it exists in your company.  
**\*\*What happens.\*\*** The row is deleted and the cached searches for the yacht (or all yachts, for a fleet-wide blackout) are cleared. No audit-log line is written for this one.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/blackouts/\<blackout\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": "\<blackout\_id\>"}\` (the id is the value, not \`true\`).

**\---**

**\#\# 21\. \`DELETE /admin/maintenance-windows/{window\_id}\`**

**\*\*What it is for.\*\*** Remove a maintenance window that **\*\*has not started\*\***.

**\*\*Checks (kind A).\*\***  
1\. Must still be **\*\*\`planned\`\*\***. Started, finished or cancelled windows are the yacht's maintenance history.  
2\. Refused if a maintenance log names it.

**\*\*Goes with it.\*\*** Nothing. The yacht's cached searches are cleared, since deleting a planned window frees the yacht for its dates.  
**\*\*Instead.\*\*** Cancel it: \`PATCH /admin/maintenance-windows/{id}\` with \`{"status":"cancelled"}\`, which frees the yacht just the same.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/maintenance-windows/\<window\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<window\_id\>"}\`. Refused: \`409 MAINTENANCE\_CONFLICT\` (\`current\_status\` if it is not planned, or \`maintenance\_logs\` count).

**\---**

**\#\# 22\. \`DELETE /holds/{hold\_token}\`**

**\*\*What it is for.\*\*** Release a customer's availability hold manually (for example when they abandon checkout), freeing the seats immediately.

**\*\*Checks (kind C).\*\*** Only that the hold exists in your company. **\*\*Idempotent\*\***: releasing a hold that is already expired, released or converted is a harmless no-op, not an error.  
**\*\*What happens.\*\*** An active hold is marked released and its capacity returns to the departure; cached searches are cleared. The hold row is kept.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/holds/\<hold\_token\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`204 No Content\` with an **\*\*empty body\*\***. Unknown token: \`404 NOT\_FOUND\`.

**\---**

**\# Crew**

**\#\# 23\. \`DELETE /admin/crew/{crew\_member\_id}\`**

**\*\*What it is for.\*\*** Remove someone who was **\*\*never rostered\*\*** (usually entered twice or by mistake).

**\*\*Checks (kind A).\*\*** Refused while **\*\*any assignment\*\*** names them, released and declined ones included: having been put on a trip is history the day sheet and crew pay both read.  
**\*\*Goes with it (parts).\*\*** Their certificates, yacht qualifications and leave.  
**\*\*Instead.\*\*** Deactivate them: \`PATCH /admin/crew/{id}\` with \`{"status":"inactive"}\`. Their trips stay on the record.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/\<crew\_member\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<crew\_member\_id\>"}\`. Refused: \`409 CREW\_CONFLICT\` with key \`assignments\`.

**\---**

**\#\# 24\. \`DELETE /admin/crew/{crew\_member\_id}/certifications/{certification\_id}\`**

**\*\*What it is for.\*\*** Remove a certificate or document (MMC, CPR card, CV…) entered against the wrong captain.

**\*\*Checks (kind B).\*\*** The certificate must belong to that crew member in your company (otherwise \`404\`). It names nothing and nothing names it.  
**\*\*Goes with it.\*\*** Its **\*\*uploaded file\*\*** is removed from storage too (best effort).  
**\*\*Note.\*\*** An *\*expired\** certificate should normally be **\*\*kept\*\***: that row is what explains why somebody was excluded from a trip. Nothing here sweeps by date.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/\<crew\_member\_id\>/certifications/\<certification\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<certification\_id\>"}\`, plus \`"file\_removed": true\` when a file was attached.

**\---**

**\#\# 25\. \`DELETE /admin/crew-certifications/{certification\_id}/file\`** *\*(new)\**

**\*\*What it is for.\*\*** Remove **\*\*only the uploaded file\*\*** of a captain's certificate and keep the record.

**\*\*Checks (kind C).\*\*** The certificate must have a file; otherwise \`400 VALIDATION\_FAILED\` \`"This document has no file to remove."\`.  
**\*\*Requires\*\*** \`crew/03\_certification\_files.sql\` to have been run.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/crew-certifications/\<certification\_id\>/file' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"id": "\<certification\_id\>", "has\_file": false, "object\_removed": true}\`.

**\---**

**\#\# 26\. \`DELETE /admin/crew/{crew\_member\_id}/yachts/{yacht\_id}\`**

**\*\*What it is for.\*\*** Take a yacht off a captain's list of hulls they are qualified on.

**\*\*Checks (kind B).\*\*** The crew member must exist; if they were not qualified on that yacht, \`404 NOT\_FOUND\` \`"Qualification not found."\`.  
**\*\*Goes with it.\*\*** Nothing else.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/\<crew\_member\_id\>/yachts/\<yacht\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\`

\`\`\`json  
{  
  "deleted": true,  
  "crew\_member\_id": "\<crew\_member\_id\>",  
  "yacht\_id": "\<yacht\_id\>"  
}  
\`\`\`

**\---**

**\#\# 27\. \`DELETE /admin/crew/{crew\_member\_id}/unavailability/{block\_id}\`**

**\*\*What it is for.\*\*** Remove a window of leave, sickness or outside work.

**\*\*Checks (kind B).\*\*** The window must belong to that crew member in your company (otherwise \`404\`).  
**\*\*Goes with it.\*\*** Nothing. The captain becomes available again for those dates.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/crew/\<crew\_member\_id\>/unavailability/\<block\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<block\_id\>"}\`.

**\---**

**\#\# 28\. \`DELETE /admin/crew-requirements/{requirement\_id}\`**

**\*\*What it is for.\*\*** Remove a crew requirement ("this trip needs a captain and a mate").

**\*\*Checks (kind B).\*\*** Only that it exists in your company. It is configuration, not history: no booking references one, because the requirement is worked out at the moment someone asks.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/crew-requirements/\<requirement\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<requirement\_id\>"}\`.

**\---**

**\#\# 29\. \`DELETE /admin/bookings/{booking\_id}/assignments/{assignment\_id}\`**

**\*\*What it is for.\*\*** Take a captain or crew member **\*\*off a trip without replacing them\*\***.

**\*\*Kind C: released, not deleted.\*\*** The record that somebody was rostered is the point, which is why this returns the row (status \`released\`) instead of an empty \`204\`. A timeline entry "crew released" is written on the booking.

**\*\*Checks.\*\*** The assignment must belong to that booking (otherwise \`404\`). The status change must be allowed: a \`completed\` or already \`released\`/\`declined\` assignment cannot be released again, and the \`409\` lists the allowed moves.  
**\*\*Optional body.\*\*** \`{"note": "…"}\` stores a reason on the assignment. Send \`X-Actor-Id\` to record who released it.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/bookings/aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c/assignments/9eaf9be6-b710-4308-9b81-1073d91efaa9' \\  
  \-H 'accept: application/json' \\  
  \-H 'Content-Type: application/json' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001' \\  
  \-d '{"note": "Captain unavailable"}'  
\`\`\`

**\*\*Response:\*\*** \`200\`, the assignment row, now released (fields as in the Payment Reconciliation sample in \`report.md\`):

\`\`\`json  
{  
  "id": "9eaf9be6-b710-4308-9b81-1073d91efaa9",  
  "booking\_id": "aac1ea6e-ebb9-4c4d-a1de-7d1ed774a99c",  
  "assignee\_type": "crew",  
  "assignee\_id": "9c7dffec-8981-434f-9d14-d1f31ff033ed",  
  "role": "captain",  
  "status": "released",  
  "released\_at": "\<time of release\>",  
  "note": "Captain unavailable"  
}  
\`\`\`

Refused (illustrative): \`409\`, \`"A completed assignment cannot become released. Allowed from here: \['nothing — this is final'\]."\` with \`current\_status\` and \`allowed\`.

**\---**

**\# Pricing and policies**

All of these answer \`409 PRICING\_CONFLICT\`. A booking records its price **\*\*lines\*\*** (a label and an amount) but not the rule that produced them, so a fee, tax, discount or rate that has priced anything cannot be proven unused. These rules are therefore deliberately **\*\*conservative\*\***: archiving is always available and never loses history.

**\#\# 30\. \`DELETE /admin/seasons/{season\_id}\`**

**\*\*What it is for.\*\*** Remove a pricing season nothing prices from.

**\*\*Checks (kind A).\*\*** Refused if a **\*\*rate-card entry\*\*** or a **\*\*fleet\*\*** (as its operating season) names it, or a **\*\*stored quote's\*\*** price explanation names it.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/seasons/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/seasons/\<season\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<season\_id\>"}\`. Refused: \`409\` with keys \`rate\_card\_entries\`, \`fleets\`, \`quotes\`.

**\---**

**\#\# 31\. \`DELETE /admin/rate-cards/{rate\_card\_id}\`**

**\*\*What it is for.\*\*** Remove a **\*\*draft\*\*** rate card.

**\*\*Checks (kind A).\*\*** Must be **\*\*\`draft\`\*\***: a published card is the price history bookings were taken under. Also refused if a **\*\*stored quote\*\*** was priced from it (a card can be put back to draft, which clears its publish date, so a quote naming it still refuses).  
**\*\*Goes with it (parts).\*\*** All of the card's price entries.  
**\*\*Instead.\*\*** Archive it and publish a corrected one.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-cards/\<rate\_card\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<rate\_card\_id\>"}\`. Refused: \`409 PRICING\_CONFLICT\` (\`current\_status\` if published/archived, or \`quotes\` count).

**\---**

**\#\# 32\. \`DELETE /admin/rate-card-entries/{entry\_id}\`**

**\*\*What it is for.\*\*** Remove one price line from a **\*\*draft\*\*** card.

**\*\*Checks (kind A).\*\*** The entry's **\*\*rate card must be \`draft\`\*\*** (the card is locked while the entry is checked, so it cannot be published mid-delete). Also refused if a stored quote was priced from this entry.  
**\*\*Instead.\*\*** Archive its card and publish a corrected one.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/rate-card-entries/\<entry\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<entry\_id\>"}\`. Refused: \`409 PRICING\_CONFLICT\`, e.g. \`"A rate card entry can only be deleted while its rate card is a draft; it is published. …"\`.

**\---**

**\#\# 33\. \`DELETE /admin/fees/{fee\_id}\`**  
**\#\# 34\. \`DELETE /admin/taxes/{tax\_id}\`**  
**\#\# 35\. \`DELETE /admin/discounts/{discount\_id}\`**

**\*\*What they are for.\*\*** Remove a fee rule, tax rule or discount that **\*\*has priced nothing\*\***.

**\*\*Checks (kind A).\*\*** Refused if **\*\*any quote or booking in the rule's scope has been taken since the rule was created\*\***. Scope is the rule's tour type or offering, or **\*\*every booking\*\*** when it names none. No quote or booking records which fee, tax or discount produced a line, so any of them may owe a figure on its invoice to this rule. For a discount, \`times\_redeemed\` needs no check of its own: a redemption is a booking taken after the discount existed, which this already counts.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/fees/{id}\`, \`/admin/taxes/{id}\` or \`/admin/discounts/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/fees/\<fee\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

(Same call shape for \`/v2/admin/taxes/\<tax\_id\>\` and \`/v2/admin/discounts/\<discount\_id\>\`.)

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<id\>"}\`. Refused: \`409 PRICING\_CONFLICT\`, listing \`quotes\` and \`bookings\` counts.

**\---**

**\#\# 36\. \`DELETE /admin/deposit-policies/{policy\_id}\`**  
**\#\# 37\. \`DELETE /admin/cancellation-policies/{policy\_id}\`**

**\*\*What they are for.\*\*** Remove a deposit policy or cancellation policy nothing is sold under.

**\*\*Checks (kind A).\*\*** Refused if the policy is attached to a **\*\*tour type\*\***, an **\*\*offering\*\***, a **\*\*quote\*\***, is the **\*\*company default\*\***, or is frozen into a **\*\*booking\*\*** (a booking keeps no policy column; the terms it was taken under are stored as a snapshot, and that snapshot is searched).  
**\*\*Goes with it (parts).\*\*** A cancellation policy's **\*\*refund tiers\*\*** go with it.  
**\*\*Instead.\*\*** Archive it; whatever it is attached to keeps it.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/cancellation-policies/\<policy\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

(Same call shape for \`/v2/admin/deposit-policies/\<policy\_id\>\`.)

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<policy\_id\>"}\`. Refused: \`409 PRICING\_CONFLICT\` with keys \`tour\_types\`, \`offerings\`, \`quotes\`, \`company\_default\`, \`bookings\`.

**\---**

**\# Add-ons and documents**

**\#\# 38\. \`DELETE /admin/catalog/add-ons/{add\_on\_id}\`**

**\*\*What it is for.\*\*** Remove a **\*\*draft\*\*** extra (catering, flowers…) no experience has offered.

**\*\*Checks (kind A).\*\*** Must be **\*\*\`draft\`\*\***. Refused if **\*\*any attachment\*\*** names it (archived ones too, because they explain old invoice lines) or a **\*\*stored quote\*\*** selected it.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/catalog/add-ons/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/add-ons/\<add\_on\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<add\_on\_id\>"}\`. Refused: \`409 CATALOG\_CONFLICT\` (\`current\_status\`, or \`attachments\` / \`quotes\` counts).

**\---**

**\#\# 39\. \`DELETE /admin/catalog/tour-types/{tour\_type\_id}/add-ons/{add\_on\_id}\`**

**\*\*What it is for.\*\*** Stop offering an extra on an experience.

**\*\*Kind C: archival, never a delete.\*\*** A booking's invoice lines carry the extra's *\*name\** but not its id, so the attachment is what still explains them. The row stays and comes back with \`status: "archived"\`.  
**\*\*Idempotent.\*\*** Detaching something already detached returns it unchanged, and the **\*\*original \`archived\_at\` is kept\*\***: the first withdrawal is the one that means something. Nothing already booked is touched.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/tour-types/\<tour\_type\_id\>/add-ons/\<add\_on\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\`, the attachment row with \`"status": "archived"\` and an \`archived\_at\` timestamp.

**\---**

**\#\# 40\. \`DELETE /admin/document-templates/{template\_id}\`**

**\*\*What it is for.\*\*** Remove a **\*\*draft\*\*** version of a document template (agreement, waiver) that never reached a tour type or a booking.

**\*\*Checks (kind A).\*\*** Must be **\*\*\`draft\`\*\***. Refused if any tour-type **\*\*attachment\*\*** names it (archived ones too) or it was ever **\*\*rendered onto a booking\*\***: a signature attests to the exact text the template produced, and that text must stay findable for as long as the signature exists.  
**\*\*Instead.\*\*** Archive it: \`PATCH /admin/document-templates/{id}\` with \`{"status":"archived"}\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/document-templates/\<template\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\` \`{"deleted": true, "id": "\<template\_id\>"}\`. Refused: \`409 DOCUMENT\_CONFLICT\` (\`current\_status\`, or \`attachments\` / \`booking\_documents\` counts).

**\---**

**\#\# 41\. \`DELETE /admin/catalog/tour-types/{tour\_type\_id}/documents/{template\_id}\`**

**\*\*What it is for.\*\*** Stop requiring a document on an experience.

**\*\*Kind C: archival, never a delete.\*\*** A booking already taken references what it was asked to sign, so the requirement row survives and the response shows its archived state. Idempotent; a repeat keeps the original \`archived\_at\`. Unknown requirement: \`404 NOT\_FOUND\`, \`"Document requirement not found."\`.

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/admin/catalog/tour-types/\<tour\_type\_id\>/documents/\<template\_id\>' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response:\*\*** \`200\`, the requirement row with \`"status": "archived"\`.

**\---**

**\# Customers**

**\#\# 42\. \`DELETE /customers/{customer\_id}\`**

**\*\*What it is for.\*\*** Remove a customer **\*\*with no history\*\***, usually a duplicate entered by mistake.

**\*\*Checks (kind A).\*\*** Refused while **\*\*any booking, quote, payment or credit note\*\*** names them.  
**\*\*Goes with it.\*\*** Nothing.  
**\*\*Instead.\*\*** Archive them: \`PATCH /customers/{id}\` with \`{"status":"archived"}\`. (Archiving itself is refused while the customer has live bookings: cancel or complete them first.)

\`\`\`bash  
curl \-X 'DELETE' \\  
  'http\://127.0.0.1:8000/v2/customers/c716d2d6-72b9-4356-94cc-c77cdbc77573' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'X-Actor-Id: admin-test-001'  
\`\`\`

**\*\*Response (refused: this customer has bookings, so illustrative counts):\*\*** \`409\`

\`\`\`json  
{  
  "detail": {  
    "status": 409,  
    "code": "CUSTOMER\_CONFLICT",  
    "detail": "This customer is still in use: 5 bookings. Archive them instead (PATCH /customers/c716d2d6-72b9-4356-94cc-c77cdbc77573 with status: archived); their bookings and payments name them.",  
    "bookings": 5  
  }  
}  
\`\`\`

**\*\*Response (deleted, for a customer with no history):\*\*** \`200\` \`{"deleted": true, "id": "\<customer\_id\>"}\`.

**\---**

**\# What has no delete endpoint (on purpose)**

\| Thing \| Why \| What to use \|  
\|---\|---\|---\|  
\| **\*\*Bookings\*\*** \| A booking is a legal and financial record \| \`POST /bookings/{id}/cancel\` \|  
\| **\*\*Payments and refunds\*\*** \| The ledger is never rewritten \| \`POST /payments/{id}/void\`, \`POST /refunds/{id}/void\` \|  
\| **\*\*Credit notes\*\*** \| Same \| \`POST /admin/credit-notes/{id}/void\` \|  
\| **\*\*Payment checks\*\*** \| Append-only record of who reviewed what \| Record a newer review \|  
\| **\*\*Quotes\*\*** \| A stored quote explains a price \| Let it expire \|  
\| **\*\*Documents issued to a booking\*\*** \| A signature attests to exact text \| \`POST /admin/documents/{id}/void\` \|

**\---**

**\# How to test these safely**

1\. **\*\*Create a throwaway row\*\*** of the thing you want to test (for example a new region, or a new draft yacht).  
2\. **\*\*Delete it\*\*** with the cURL above. Expect \`200\` and \`{"deleted": true, …}\`.  
3\. **\*\*Repeat the same delete.\*\*** Expect \`404 NOT\_FOUND\` (it is gone).  
4\. **\*\*Try an in-use row.\*\*** For example \`DELETE /admin/yachts/\<Wanderlust id\>\`: Wanderlust has bookings and is not a draft, so you should get \`409\` with counts and an "instead" hint. Nothing is changed by a refused delete.  
5\. **\*\*Try another company's id\*\*** (change \`X-Company-Id\`). Expect \`404\`, never \`403\`.  
6\. For the **\*\*kind C\*\*** endpoints (releasing an assignment, detaching an add-on, releasing a hold, removing a file), check that the **\*\*record is still there\*\*** afterwards: the row should show \`released\`/\`archived\`, or the certificate should still exist without its file.

