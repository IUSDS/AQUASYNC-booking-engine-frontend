# **Multi-Region, Multi-Marina & Multi-Resource API Testing Documentation**

Project: Aquasync Booking Engine  
Module: Fleet, Yacht, Marina and Resource Management  
Company: Kokomo (`be-co-kokomo`)  
Test Result: 7 functional scenarios passed

This documents the APIs we tested together, including the actual IDs, cURL commands, responses, and an explanation of what each endpoint does.

We tested three major improvements:

1. One fleet can operate in multiple regions.  
2. One yacht can belong to multiple regions and marinas.  
3. One resource can be assigned to multiple regions and yachts.

## **1\. Understanding the New Functionality**

Previously, a fleet, yacht, or resource generally had one primary region or location.

The new system keeps its home region or marina while allowing additional assignments.

Gulf Coast Test Fleet

Assigned to Miami and Sarasota

Gulf Coast Test Yacht

Automatically inherits Miami and Sarasota

Miami Test Marina

Home Marina

Marina Jack

Additional Marina

E-foils — 6 Units

Assigned to Miami, Sarasota, Gulf Coast Test Yacht and Wanderlust

This allows a yacht operator to manage multiple operating locations without creating duplicate fleets, yachts, or resources.

## **2\. Test Environment**

All examples use the following configuration:

| Field | Value |
| ----- | ----- |
| Base URL | `http://127.0.0.1:8000` |
| Swagger | `http://127.0.0.1:8000/docs` |
| Header | `X-Company-Id: be-co-kokomo` |
| Company | Kokomo |
| Home Region | Miami |
| Additional Region | Sarasota |

### **Actual IDs Used**

| Record | ID |
| ----- | ----- |
| Miami Region | `ac162bc2-75dc-4682-969d-7926862bd28d` |
| Sarasota Region | `d084e550-8e60-43d0-b571-d2cffd7d9346` |
| Gulf Coast Test Fleet | `30246724-fe5e-4b43-8124-b4e6aa0f351a` |
| Gulf Coast Test Yacht | `0b830a6e-1caa-4419-8054-548e5bed1c4f` |
| Miami Test Marina | `6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2` |
| Marina Jack | `f9e00e7c-f7bb-4a95-977f-fe0e9db07565` |
| E-foils Resource | `204d2c50-40ef-4814-85ff-5da76674004c` |
| Wanderlust Yacht | `1c82ebfa-93fc-4c10-a456-5033f7e4c4b7` |

## **API 1 — Get All Regions**

GET  
`/v2/admin/regions`

### **What Does This Endpoint Do?**

Retrieves the existing regions belonging to a company.

A region represents an operating area such as Miami or Sarasota. Each region has its own name, time zone, coordinates, and status.

We called this API to retrieve valid region IDs before creating a fleet with multiple region assignments.

### **cURL**

```

curl -X GET \
  "http://127.0.0.1:8000/v2/admin/regions" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "accept: application/json"
```

### **Actual Response — Condensed**

```

{
  "regions": [
    {
      "id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "name": "Miami",
      "timezone": "America/New_York",
      "status": "active"
    },
    {
      "id": "d084e550-8e60-43d0-b571-d2cffd7d9346",
      "name": "Sarasota",
      "timezone": "America/New_York",
      "status": "active"
    },
    {
      "id": "be-rg-sarasota",
      "name": "Sarasota (sandbox)",
      "status": "active"
    },
    {
      "id": "be-rg-sarasota2",
      "name": "Tampa Bay",
      "status": "active"
    },
    {
      "id": "db72241c-e620-4b98-bd93-e53e7039a29a",
      "name": "Test Region Yash",
      "status": "active"
    }
  ]
}
```

### **What We Verified**

The system successfully retrieved five existing regions.

For our tests, we selected:

* Miami as the home region.  
* Sarasota as the additional region.

Passed

## **API 2 — Create Fleet Assigned to Multiple Regions**

POST  
`/v2/admin/fleets`

### **What Does This Endpoint Do?**

Creates a fleet and allows it to operate in more than one region.

A fleet is a logical group of yachts. Instead of creating separate fleets for Miami and Sarasota, the same fleet can operate in both locations.

### **cURL**

```

curl -X POST \
  "http://127.0.0.1:8000/v2/admin/fleets" \
  -H "Content-Type: application/json" \
  -H "X-Company-Id: be-co-kokomo" \
  -d '{
    "name": "Gulf Coast Test Fleet",
    "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
    "region_ids": [
      "ac162bc2-75dc-4682-969d-7926862bd28d",
      "d084e550-8e60-43d0-b571-d2cffd7d9346"
    ]
  }'
```

### **Actual Response**

```

{
  "id": "30246724-fe5e-4b43-8124-b4e6aa0f351a",
  "company_id": "be-co-kokomo",
  "name": "Gulf Coast Test Fleet",
  "code": null,
  "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
  "home_marina_id": null,
  "operating_season_id": null,
  "status": "active",
  "archived_at": null,
  "created_at": "2026-11-03T21:17:35+00:00",
  "updated_at": "2026-11-03T21:17:35+00:00",
  "region_ids": [
    "ac162bc2-75dc-4682-969d-7926862bd28d",
    "d084e550-8e60-43d0-b571-d2cffd7d9346"
  ]
}
```

### **Explanation of Important Fields**

| Field | Meaning |
| ----- | ----- |
| `region_id` | Home or primary region of the fleet |
| `region_ids` | All regions assigned to the fleet, including home |
| `status` | Current fleet status |
| `id` | Unique fleet identifier |

Important: The home region must be included in the `region_ids` list.

### **Result**

The Gulf Coast Test Fleet was successfully assigned to Miami and Sarasota.

Passed

## **API 3 — Create Yacht and Automatically Inherit Fleet Regions**

POST  
`/v2/admin/yachts`

### **What Does This Endpoint Do?**

Creates a yacht under an existing fleet.

The new feature allows the yacht to automatically inherit all regions assigned to its fleet, as long as we don't explicitly override its region assignment during creation.

### **cURL**

```

curl -X POST \
  "http://127.0.0.1:8000/v2/admin/yachts" \
  -H "Content-Type: application/json" \
  -H "X-Company-Id: be-co-kokomo" \
  -d '{
    "name": "Gulf Coast Test Yacht",
    "slug": "gulf-coast-test-yacht",
    "fleet_id": "30246724-fe5e-4b43-8124-b4e6aa0f351a",
    "capacity_max_guests": 12,
    "turnaround_minutes": 45,
    "timezone": "America/New_York",
    "status": "draft"
  }'
```

### **Actual Response**

```

{
  "id": "0b830a6e-1caa-4419-8054-548e5bed1c4f",
  "company_id": "be-co-kokomo",
  "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
  "fleet_id": "30246724-fe5e-4b43-8124-b4e6aa0f351a",
  "category_id": null,
  "home_marina_id": null,
  "name": "Gulf Coast Test Yacht",
  "slug": "gulf-coast-test-yacht",
  "capacity_max_guests": 12,
  "turnaround_minutes": 45,
  "timezone": "America/New_York",
  "status": "draft",
  "published_at": null,
  "region_ids": [
    "ac162bc2-75dc-4682-969d-7926862bd28d",
    "d084e550-8e60-43d0-b571-d2cffd7d9346"
  ],
  "marina_ids": []
}
```

### **What We Tested**

We intentionally omitted:

* `region_id`  
* `region_ids`

This allowed Aquasync to inherit the region assignments from the parent fleet.

The backend correctly inherited both Miami and Sarasota.

### **Additional Finding — Yacht Publication Validation**

Initially, we attempted to create the yacht with `status: active`.

The backend rejected it:

```

{
  "detail": {
    "status": 409,
    "code": "CATALOG_CONFLICT",
    "detail": "This yacht cannot be published because it has no category and it has no specification."
  }
}
```

This happened because a yacht must have its required catalog information before being published.

We therefore created it in `draft` status, which succeeded.

Why this matters: We can test yacht and fleet assignments without having to complete the entire publishing workflow first.

Passed

## **API 4 — Get All Marinas**

GET  
`/v2/admin/marinas`

### **What Does This Endpoint Do?**

Retrieves the marinas registered under the company.

Each marina belongs to a region and has its own location and status.

We used this endpoint to identify two active marinas for our test yacht.

### **cURL**

```

curl -X GET \
  "http://127.0.0.1:8000/v2/admin/marinas" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "accept: application/json"
```

### **Actual Response — Condensed**

```

{
  "marinas": [
    {
      "id": "2544639e-a7fa-4656-b38c-615d5abb7b42",
      "region_id": "db72241c-e620-4b98-bd93-e53e7039a29a",
      "name": "Kokomo Yacht Club Marina",
      "status": "active"
    },
    {
      "id": "f9e00e7c-f7bb-4a95-977f-fe0e9db07565",
      "region_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",
      "name": "Marina Jack",
      "status": "active"
    },
    {
      "id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",
      "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "name": "Miami Test Marina",
      "status": "active"
    },
    {
      "id": "7526a557-9a8b-4ff4-a695-b4b58a70ff35",
      "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "name": "test",
      "status": "active"
    }
  ]
}
```

### **Result**

The API returned four marinas, including the two we selected for testing.

| Marina | Region |
| ----- | ----- |
| Miami Test Marina | Miami |
| Marina Jack | Sarasota |

Passed

## **API 5 — Assign Multiple Marinas to One Yacht**

PATCH  
`/v2/admin/yachts/{yacht_id}`

### **What Does This Endpoint Do?**

Updates an existing yacht and assigns it to multiple marinas.

The new functionality allows the yacht to retain a home marina while also being associated with other departure marinas.

### **cURL**

```

curl -X PATCH \
  "http://127.0.0.1:8000/v2/admin/yachts/0b830a6e-1caa-4419-8054-548e5bed1c4f" \
  -H "Content-Type: application/json" \
  -H "X-Company-Id: be-co-kokomo" \
  -d '{
    "home_marina_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",
    "marina_ids": [
      "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",
      "f9e00e7c-f7bb-4a95-977f-fe0e9db07565"
    ]
  }'
```

### **Actual Response — Selected Fields**

```

{
  "id": "0b830a6e-1caa-4419-8054-548e5bed1c4f",
  "company_id": "be-co-kokomo",
  "name": "Gulf Coast Test Yacht",
  "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
  "fleet_id": "30246724-fe5e-4b43-8124-b4e6aa0f351a",
  "home_marina_id": "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",
  "status": "draft",
  "region_ids": [
    "ac162bc2-75dc-4682-969d-7926862bd28d",
    "d084e550-8e60-43d0-b571-d2cffd7d9346"
  ],
  "marina_ids": [
    "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",
    "f9e00e7c-f7bb-4a95-977f-fe0e9db07565"
  ]
}
```

### **Explanation**

| Field | Meaning |
| ----- | ----- |
| `home_marina_id` | Yacht's primary marina |
| `marina_ids` | All assigned marinas, including the home marina |
| `region_ids` | Regions where the yacht is registered to operate |

### **What We Verified**

The yacht now has:

* Home Marina: Miami Test Marina  
* Additional Marina: Marina Jack, Sarasota  
* Home Region: Miami  
* Additional Region: Sarasota

The yacht remained in `draft` status.

Business benefit: One yacht can be configured for multiple departure locations without creating duplicate yacht records.

This is a location assignment feature, not permission to physically book the same yacht at two marinas simultaneously. Actual departures must still satisfy availability and scheduling restrictions.

Passed

## **API 6 — Get Existing Resources**

GET  
`/v2/admin/resources`

### **What Does This Endpoint Do?**

Retrieves equipment and operational resources owned by the company.

Examples include E-foils, paddleboards, jet skis, and other resources used during yacht charter experiences.

### **cURL**

```

curl -X GET \
  "http://127.0.0.1:8000/v2/admin/resources" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "accept: application/json"
```

### **Actual Response**

```

{
  "resources": [
    {
      "id": "204d2c50-40ef-4814-85ff-5da76674004c",
      "company_id": "be-co-kokomo",
      "name": "E-foils",
      "kind": "water_toy",
      "quantity_owned": 6,
      "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "status": "active",
      "archived_at": null,
      "created_at": "2026-10-13T10:47:37+00:00",
      "updated_at": "2026-10-13T10:54:06+00:00",
      "region_ids": [
        "ac162bc2-75dc-4682-969d-7926862bd28d"
      ],
      "yacht_ids": []
    },
    {
      "id": "9c357d77-1ca6-4d60-98f0-a534936fa67c",
      "company_id": "be-co-kokomo",
      "name": "Paddleboards",
      "kind": "water_toy",
      "quantity_owned": 4,
      "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "status": "active",
      "archived_at": null,
      "created_at": "2026-09-28T09:31:05+00:00",
      "updated_at": "2026-09-28T09:31:05+00:00",
      "region_ids": [
        "ac162bc2-75dc-4682-969d-7926862bd28d"
      ],
      "yacht_ids": []
    }
  ]
}
```

### **Explanation**

Before updating the resource:

* E-foils had 6 units.  
* Paddleboards had 4 units.  
* Both resources were assigned only to Miami.  
* Neither resource had explicit yacht assignments.

An empty `yacht_ids` list means the resource has no yacht-specific restrictions; it does not necessarily mean the resource is unavailable to every yacht.

Passed

## **API 7 — Assign One Resource to Multiple Regions and Yachts**

PATCH  
`/v2/admin/resources/{resource_id}`

### **What Does This Endpoint Do?**

Updates a resource's allowed operating regions and yachts.

This is especially useful when a business shares equipment across multiple vessels or operating locations.

For example, six E-foils can be made eligible for use by specific yachts across Miami and Sarasota.

### **cURL**

```

curl -X PATCH \
  "http://127.0.0.1:8000/v2/admin/resources/204d2c50-40ef-4814-85ff-5da76674004c" \
  -H "Content-Type: application/json" \
  -H "X-Company-Id: be-co-kokomo" \
  -d '{
    "region_ids": [
      "ac162bc2-75dc-4682-969d-7926862bd28d",
      "d084e550-8e60-43d0-b571-d2cffd7d9346"
    ],
    "yacht_ids": [
      "0b830a6e-1caa-4419-8054-548e5bed1c4f",
      "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7"
    ]
  }'
```

### **Actual Response**

```

{
  "id": "204d2c50-40ef-4814-85ff-5da76674004c",
  "company_id": "be-co-kokomo",
  "name": "E-foils",
  "kind": "water_toy",
  "quantity_owned": 6,
  "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
  "status": "active",
  "archived_at": null,
  "created_at": "2026-10-13T10:47:37+00:00",
  "updated_at": "2026-10-13T10:54:06+00:00",
  "region_ids": [
    "ac162bc2-75dc-4682-969d-7926862bd28d",
    "d084e550-8e60-43d0-b571-d2cffd7d9346"
  ],
  "yacht_ids": [
    "0b830a6e-1caa-4419-8054-548e5bed1c4f",
    "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7"
  ]
}
```

### **How Resource Restrictions Work**

Aquasync evaluates region and yacht restrictions together.

| Resource configuration | Eligibility rule |
| ----- | ----- |
| Region IDs only | Eligible for yachts operating in an allowed region |
| Yacht IDs only | Eligible only for specified yachts |
| Both region and yacht IDs | Yacht must satisfy both restrictions |
| Neither restriction | Company-wide resource, subject to other availability rules |

Example: E-foils are now configured for Miami and Sarasota, and limited to Gulf Coast Test Yacht and Wanderlust.

A different yacht in Sarasota would not automatically qualify for these E-foils because it is not on the permitted yacht list.

### **What We Verified**

The resource update successfully saved:

* Two regions.  
* Two yachts.  
* Original home region.  
* Original quantity of six.  
* Active status.

Important: This test verified the saved configuration. We did not yet test whether the live booking availability engine actually enforces every resource restriction.

Passed

## **API 8 — Filter Resources by Additional Region**

GET  
`/v2/admin/resources?region_id={region_id}`

### **What Does This Endpoint Do?**

Returns resources that are associated with a requested region.

Previously, a filter could depend only on the resource's home region.

The new functionality includes resources associated with additional regions.

### **cURL — Search Sarasota Resources**

```

curl -X GET \
  "http://127.0.0.1:8000/v2/admin/resources?region_id=d084e550-8e60-43d0-b571-d2cffd7d9346" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "accept: application/json"
```

### **Actual Response**

```

{
  "resources": [
    {
      "id": "204d2c50-40ef-4814-85ff-5da76674004c",
      "company_id": "be-co-kokomo",
      "name": "E-foils",
      "kind": "water_toy",
      "quantity_owned": 6,
      "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "status": "active",
      "archived_at": null,
      "created_at": "2026-10-13T10:47:37+00:00",
      "updated_at": "2026-10-13T10:54:06+00:00",
      "region_ids": [
        "ac162bc2-75dc-4682-969d-7926862bd28d",
        "d084e550-8e60-43d0-b571-d2cffd7d9346"
      ],
      "yacht_ids": [
        "0b830a6e-1caa-4419-8054-548e5bed1c4f",
        "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7"
      ]
    }
  ]
}
```

### **What We Tested**

We filtered resources by Sarasota.

The system returned E-foils even though their home region is Miami.

Paddleboards did not appear because they were not assigned to Sarasota.

Why this matters: Admins can now find shared equipment by any assigned region, not only its home location.

Passed

## **API 9 — Filter Yachts by Additional Region**

GET  
`/v2/admin/yachts?region_id={region_id}`

### **What Does This Endpoint Do?**

Returns all yachts associated with a selected region, including yachts whose home region is somewhere else.

This is particularly useful when an operator manages yachts that serve several locations.

### **cURL — Search Sarasota Yachts**

```

curl -X GET \
  "http://127.0.0.1:8000/v2/admin/yachts?region_id=d084e550-8e60-43d0-b571-d2cffd7d9346" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "accept: application/json"
```

### **Actual Response — Condensed**

```

{
  "yachts": [
    {
      "id": "0b830a6e-1caa-4419-8054-548e5bed1c4f",
      "name": "Gulf Coast Test Yacht",
      "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "status": "draft",
      "region_ids": [
        "ac162bc2-75dc-4682-969d-7926862bd28d",
        "d084e550-8e60-43d0-b571-d2cffd7d9346"
      ],
      "marina_ids": [
        "6e7d9d4f-04d5-47e6-ba8f-cd5a2345e5f2",
        "f9e00e7c-f7bb-4a95-977f-fe0e9db07565"
      ]
    },
    {
      "id": "26013e4c-598b-443e-a799-9fd77bde352d",
      "name": "Ocean Star",
      "region_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",
      "status": "draft"
    },
    {
      "id": "1d99c978-3369-4ce0-a0b8-b68f8ea8d252",
      "name": "one and only",
      "region_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",
      "status": "active"
    },
    {
      "id": "d7457105-db9d-41cc-9f19-cbd6e63d5e78",
      "name": "Serenity",
      "region_id": "d084e550-8e60-43d0-b571-d2cffd7d9346",
      "status": "active"
    }
  ]
}
```

### **What We Verified**

Aquasync returned four yachts when searching Sarasota:

| Yacht | Home Region | Appeared in Sarasota Search |
| ----- | ----- | ----- |
| Gulf Coast Test Yacht | Miami | Yes |
| Ocean Star | Sarasota | Yes |
| one and only | Sarasota | Yes |
| Serenity | Sarasota | Yes |

The key result was Gulf Coast Test Yacht.

Even though its home region is Miami, the backend returned it in the Sarasota search because Sarasota is included in its `region_ids`.

Business benefit: Operators can search for yachts across all associated operating regions without changing the yacht's primary region.

Passed

## **10\. What Changed in the Backend?**

The developer introduced five additional association tables.

| MySQL Table | Purpose |
| ----- | ----- |
| `fleet_regions` | Links fleets to multiple regions |
| `yacht_regions` | Links yachts to multiple regions |
| `yacht_marinas` | Links yachts to multiple marinas |
| `resource_regions` | Links resources to multiple regions |
| `resource_yachts` | Links resources to multiple yachts |

### **Why Are These Tables Necessary?**

Previously, a yacht had a single `region_id` field.

For example:

```
{
  "name": "Gulf Coast Test Yacht",
  "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d"
}
```

That field can hold only one region ID.

Now, additional region assignments are stored through the link table and returned as a list:

```
{
  "name": "Gulf Coast Test Yacht",
  "region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
  "region_ids": [
    "ac162bc2-75dc-4682-969d-7926862bd28d",
    "d084e550-8e60-43d0-b571-d2cffd7d9346"
  ]
}
```

The original `region_id` remains the home region for compatibility with existing behavior, while `region_ids` represents the full set of assigned regions.

The same principle applies to fleets and resources. Yachts additionally support `marina_ids`, and resources support `yacht_ids`.

**Detailed Summary of Issues Fixed (4, 5, 7–11)**

Based on the latest backend implementation report, all seven reported issues have been addressed in the code.

The developer reported 510 tests passing and 2 existing season-related test failures. The changes have not been committed, and some functionality still requires verification against your actual MySQL database.

Below is a detailed explanation of what was wrong, what we changed, how the new functionality works, and its benefits.

## **Overview of Fixes**

| Issue | Problem | Implemented Solution | Status |
| ----- | ----- | ----- | ----- |
| 4 | Unclear backend error messages | Detailed, structured API errors | Implemented |
| 5 | Slow departure generation | Bulk processing and optimized queries | Implemented |
| 7 | Only one departure per day | Multiple departure times with spacing validation | Implemented |
| 8 | Captain certification types not relevant | Six predefined maritime and crew document types | Implemented |
| 9 | No certificate file upload | Upload, retrieve, replace, and delete files | Implemented |
| 10 | Midnight (`00:00`) not working | Corrected time parsing and validation | Implemented; live DB test pending |
| 11 | Missing edit/delete operations | Added PATCH and DELETE endpoints | Implemented |

## **Issue 4 — Improved Backend Error Messages**

### **What was the problem?**

Previously, when a booking failed, the backend could return an error that wasn't sufficiently clear for the frontend to explain the problem to the administrator.

For example, a yacht operating in Sarasota might require an E-foil resource assigned only to Miami.

The booking would fail, but the admin needed to know which resource caused the failure and why.

### **What have we fixed?**

The backend now returns more descriptive errors covering:

* Resource unavailable in the yacht's operating region.  
* Resource restricted to other yachts.  
* Resource archived or inactive.  
* Resource quantity insufficient for the booking.  
* Guest count outside the permitted range.  
* Insufficient remaining capacity.  
* Invalid API request fields.  
* Unsupported or invalid yacht photo/document uploads.

### **Example — Resource not available in a region**

Suppose:

* Yacht: Wanderlust  
* Booking region: Sarasota  
* Required resource: E-foils  
* Resource assigned only to Miami

The backend can now return an explanation similar to:

> 'E-foil' is not available in the region this yacht operates in. Assign it to that region to make it available.

This example reflects the implemented error behavior, rather than a captured response from our live API tests.

### **Example — Insufficient guest capacity**

If only 3 seats remain but the customer requests 5, the backend explains that capacity is insufficient and provides the relevant quantities.

### **Technical changes**

The developer updated error handling so malformed requests use a consistent structured response with a field-level `errors` list instead of FastAPI's default unformatted validation response.

Invalid file uploads that previously could produce HTTP 500 errors now return HTTP 400 with an explanation.

### **Why is this useful?**

The frontend can display meaningful messages such as:

"E-foils are not available for the selected yacht in Sarasota."

Instead of showing a generic booking error, staff can identify and resolve the actual problem.

Testing status: Implemented and covered by automated tests; we haven't completed live Swagger verification of all error cases.

## **Issue 5 — Optimized Bulk Departure Generation**

### **What was the problem?**

When the administrator generated departure slots over a long date range, the backend took too long to respond.

For example, generating departures for three months required repeated database operations for each date.

This made bulk scheduling inefficient.

### **What have we fixed?**

The developer changed departure generation from repeated per-date processing to bulk processing.

Previously: Approximately four database queries per date.

Now: The backend reads the scheduling window together and writes departures in bulk.

### **Reported performance improvement**

Database Queries for 63 Departure Dates

Before Optimization

# **269**

queries

After Optimization

# **5**

queries

Approximately 98% fewer database queries

This is the developer's reported query-count reduction, not a measured reduction in response time.

### **How does it work now?**

Suppose an admin wants to generate daily departures for Wanderlust from January 1 through March 31, 2027\.

The process becomes:

1. Admin configures the schedule template.  
2. Admin selects the generation date range.  
3. Backend reads the relevant rules, existing departures, and restrictions in batches.  
4. Backend calculates valid slots across the range.  
5. Backend inserts the eligible departures in bulk.  
6. Admin receives a response showing created and skipped departures.

The developer also compared results against the previous implementation across 3,000 randomized scenarios, including DST changes, maintenance, blackouts, reservations, and seasons. The generated results matched.

### **Main endpoint**

`POST /v2/admin/schedule-templates/{id}/generate`

Testing status: Automated tests passed; actual MySQL response-time testing is still pending.

## **Issue 7 — Multiple Departure Slots Per Yacht Per Day**

### **What was the problem?**

The schedule template workflow previously allowed only one departure start time per day for a yacht experience.

For example, Memory Maker could have a 3-hour charter at 10:00 AM, but configuring additional departures on the same day wasn't supported through the same scheduling operation.

### **What have we fixed?**

The backend now accepts multiple departure start times.

Endpoint:

`POST /v2/admin/schedule-templates`

The new field is:

`local_start_times`

### **Example**

```

{
  "local_start_times": [
    "10:00",
    "15:00",
    "20:00"
  ],
  "duration_minutes": 180
}
```

This shows the new scheduling fields. The complete API request also needs the offering and other required template fields.

### **How does it calculate departure spacing?**

Suppose Memory Maker has:

* Charter duration: 3 hours  
* Turnaround time: 2 hours

The earliest next departure is five hours after the previous start.

Example Daily Schedule — Memory Maker

10:00 AM – 1:00 PM

Trip 1

1:00 PM – 3:00 PM: Turnaround

3:00 PM – 6:00 PM

Trip 2

6:00 PM – 8:00 PM: Turnaround

8:00 PM – 11:00 PM

Trip 3

The actual spacing validation also accounts for configured setup and breakdown requirements where applicable.

### **What if the admin enters an invalid time?**

Suppose they enter:

```
{
  "local_start_times": [
    "10:00",
    "14:00"
  ]
}
```

With a three-hour charter and two hours of turnaround, the second departure is too early.

The backend rejects the scheduling request and indicates the earliest valid start, such as 15:00 or later.

The operation is all-or-nothing, so it doesn't partially create templates when one departure time is invalid.

### **Important technical detail**

The backend creates one schedule template per requested start time.

For example, three start times create three templates, which can then be used to generate actual departures.

Testing status: Implemented and automated tests passed; live multiple-slot generation still needs verification.

Known limitation: The manual `POST /admin/availabilities` endpoint still does not perform this same spacing validation against other departures.

## **Issue 8 — Captain-Specific Certification Types**

### **What was the problem?**

The crew certification functionality needed more relevant document types for yacht captains.

The requested examples were based on documents commonly managed for captains, such as MMC, CPR, and drug consortium records.

### **What have we fixed?**

A new endpoint provides six predefined certification types:

`GET /v2/admin/crew-certification-kinds`

| Certification Type | Purpose |
| ----- | ----- |
| MMC | Merchant Mariner Credential |
| CPR Certificate | Proof of CPR training |
| State Driver's License | State-issued driver's license |
| Drug Consortium Certificate | Drug testing consortium participation documentation |
| CV | Curriculum vitae |
| Resume | Crew member's professional experience record |

### **How does this work?**

When an admin opens a captain's profile and selects Add Certification, the frontend can request the available certification kinds from the backend.

These kinds populate the certification selection options.

The six types are not automatically all mandatory.

In particular, CV and Resume are optional by default and do not require expiration dates.

### **What if we need more certification types?**

The `kind` field still accepts custom values.

For example, the admin can upload a certificate with:

`kind: stcw`

So we aren't restricted to only the six predefined kinds.

Testing status: Implemented; we should verify the kinds endpoint in Swagger.

## **Issue 9 — Crew Certification File Upload**

### **What was the problem?**

Previously, the certification workflow was primarily based on recording information such as the certificate name and issuer.

The requirement was to support uploading the actual document.

### **What have we fixed?**

The developer added the ability to upload, retrieve, replace, and delete crew certification files.

### **Main upload endpoint**

`POST /v2/admin/crew/{crew_id}/certifications/upload`

The admin can provide:

| Field | Example |
| ----- | ----- |
| `kind` | `mmc` |
| `file` | `captain_mmc.pdf` |
| `name` | MMC Certificate (optional) |
| `issuer` | Issuing organization (optional) |
| `expires_at` | `2030-01-01` |

### **Complete file lifecycle**

Upload Certificate

File Attached to Crew Certification

View / Download

Replace File

Remove File or Delete Certification

### **Relevant endpoints**

| Method | Endpoint | Function |
| ----- | ----- | ----- |
| POST | `/v2/admin/crew/{id}/certifications/upload` | Upload certificate and file |
| GET | `/v2/admin/crew-certifications/{id}/file` | View or download file |
| GET | `/v2/admin/crew-certifications/{id}/file-info` | Retrieve file metadata |
| PUT | `/v2/admin/crew-certifications/{id}/file` | Replace file |
| DELETE | `/v2/admin/crew-certifications/{id}/file` | Remove file |
| DELETE | `/v2/admin/crew/{crew_id}/certifications/{id}` | Delete certification record |

### **File validation**

The developer added validation for supported document formats:

* PDF  
* JPEG  
* PNG

Unsupported formats should produce HTTP 400 with a meaningful explanation rather than HTTP 500\.

### **Database changes**

The migration `crew/03_certification_files.sql` adds four columns:

* `s3_key`  
* `content_type`  
* `byte_size`  
* `original_filename`

Testing status: Backend implementation completed; upload testing against your configured file storage is still required.

## **Issue 10 — Midnight (`00:00`) Time Validation**

### **What was the problem?**

When an admin entered midnight, the backend could incorrectly treat it as an empty or missing time value.

For example:

`local_start_time: "00:00"`

The likely cause was the way MySQL returned a midnight `TIME` value and how Python evaluated it.

### **What have we fixed?**

The backend now handles midnight consistently, including when database values are represented as strings, Python time objects, or timedeltas.

### **Valid input**

```
{
  "local_start_time": "00:00"
}
```

This represents 12:00 AM — midnight.

### **Invalid input**

```
{
  "local_start_time": "24:00"
}
```

The API should reject `24:00` because the supported 24-hour time format ranges from `00:00` to `23:59`.

### **Why is this important?**

Some yacht charter activities may start or operate around midnight.

The availability and schedule template modules should support those times without incorrectly treating midnight as missing.

Testing status: Code fix implemented, but the developer couldn't reproduce the original issue against your MySQL database. This still needs direct Swagger verification.

## **Issue 11 — New Edit and Delete Endpoints**

### **What was the problem?**

Several records could be created but lacked complete edit or delete functionality.

This meant admins couldn't always correct mistakes or remove unnecessary records without additional backend work.

### **What have we fixed?**

The developer added or extended the following APIs.

| Functionality | Endpoint | Improvement |
| ----- | ----- | ----- |
| Blackout | `PATCH /v2/admin/blackouts/{id}` | Edit blackout periods |
| Departure | `DELETE /v2/admin/availabilities/{id}` | Delete unused departures |
| Crew Leave | `PATCH /v2/admin/crew/{id}/unavailability/{block_id}` | Edit crew absence periods |
| Yacht Document | `DELETE /v2/admin/yachts/{id}/documents/{doc_id}` | Delete document and associated file |
| Maintenance Log | `DELETE /v2/admin/yachts/{id}/maintenance-logs/{log_id}` | Delete maintenance records |
| Schedule Template | `PATCH /v2/admin/schedule-templates/{id}` | Edit scheduling rules |

### **A. Edit schedule templates**

Previously, schedule template editing was limited.

Now admins can modify:

* Departure time.  
* Duration.  
* Capacity.  
* Weekdays.  
* Operating dates.  
* Status.

Important: Editing a template does not automatically change departures already generated from that template. The updated rule applies when generating departures afterward.

### **B. Delete departures safely**

The backend can now delete an unused departure.

However, if a departure has a booking or active hold, deletion is rejected.

For example:

`409 SLOT_HAS_COMMITMENTS`

This prevents administrators from accidentally deleting a departure that customers have already reserved.

### **C. Edit crew leave**

Admins can update crew unavailability periods and reasons.

The developer also fixed time zone handling so crew leave dates are converted to UTC consistently on create and edit.

### **D. Delete yacht documents and maintenance records**

The backend now provides deletion endpoints for yacht documents and maintenance records.

Deleting a yacht document also removes its associated file.

### **E. What was intentionally not added?**

The developer did not add ordinary edit/delete operations for every financial record.

* Quotes: No general edit/delete was introduced.  
* Payments and refunds: These follow a voiding model rather than unrestricted deletion.

