Module: Booking Widget Management & Yacht Discovery  
Backend: FastAPI / MySQL  
Company ID: `be-co-kokomo`  
Status: Core Phase 1 APIs implemented and successfully tested through Swagger.

## **1\. Overview**

Phase 1 introduces the backend APIs required to create, manage, and publish booking widgets.

The customer-facing booking journey is:

Region → Experience Category → Yacht Offering → Yacht Details

This phase covers backend functionality only. The frontend team will develop the widget interface and iframe integration.

### **Test Configuration**

| Parameter | Value |
| ----- | ----- |
| Base URL | `http://127.0.0.1:8000` |
| Company ID | `be-co-kokomo` |
| Actor ID | `admin-test-001` |
| Widget ID | `91c99565-5293-4216-8902-929e57b9678f` |
| Public Key | `wgt_xc-58N7gSqa3zJ1RbGC10Ht5` |
| Offering ID | `23dcb94d-c041-4c18-beb4-08fc30c2875f` |
| Region ID | `ac162bc2-75dc-4682-969d-7926862bd28d` |
| Allowed Origin | `http://localhost:3000` |

API headers: Admin endpoints use `X-Company-Id` and `X-Actor-Id`. Public GET endpoints do not require these headers.

# **2\. Tested Endpoints**

## **API 1 — Create Booking Widget**

Passed

Endpoint: `POST /v2/admin/widgets`

Purpose: Creates a booking widget with its type, selected offerings, display settings, branding and permitted embedding websites. The backend automatically generates a unique public key.

cURL

```

curl -X POST "http://127.0.0.1:8000/v2/admin/widgets" \
  -H "Content-Type: application/json" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "X-Actor-Id: admin-test-001" \
  -d '{
    "name": "Kokomo Wanderlust Booking Widget",
    "widget_type": "item_grid",
    "offering_ids": ["23dcb94d-c041-4c18-beb4-08fc30c2875f"],
    "settings": {
      "default_region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "columns": 3,
      "show_prices": true,
      "show_descriptions": true,
      "button_label": "Book Now",
      "embed_height": 750
    },
    "branding": {
      "brand_name": "Kokomo Charters",
      "primary_color": "#037EF9",
      "accent_color": "#0A3D62",
      "text_color": "#1F2937",
      "background_color": "#FFFFFF",
      "font_family": "Arial",
      "corner_radius": 12
    },
    "allowed_origins": ["http://localhost:3000"]
  }'
```

Actual Response — HTTP 201 (selected fields)

```

{
  "id": "91c99565-5293-4216-8902-929e57b9678f",
  "company_id": "be-co-kokomo",
  "name": "Kokomo Wanderlust Booking Widget",
  "widget_type": "item_grid",
  "public_key": "wgt_xc-58N7gSqa3zJ1RbGC10Ht5",
  "status": "draft",
  "allowed_origins": ["http://localhost:3000"],
  "offering_ids": [
    "23dcb94d-c041-4c18-beb4-08fc30c2875f"
  ],
  "created_by": "admin-test-001"
}
```

Result: Widget successfully created in draft status, with its public key and branding configuration.

## **API 2 — Draft Widget Public Access**

Passed

Endpoint: `GET /v2/public/widgets/{public_key}`

Purpose: Verifies that customers cannot access unpublished widgets.

cURL

```

curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5"
```

Actual Response — HTTP 404

```

{
  "detail": {
    "status": 404,
    "code": "NOT_FOUND",
    "detail": "Widget not found."
  }
}
```

Result: Draft widgets are correctly hidden from public access.

## **API 3 — Publish Booking Widget**

Passed

Endpoint: `POST /v2/admin/widgets/{widget_id}/publish`

Purpose: Publishes a draft widget so that customers can retrieve its information through public APIs.

cURL

```

curl -X POST \
  "http://127.0.0.1:8000/v2/admin/widgets/91c99565-5293-4216-8902-929e57b9678f/publish" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "X-Actor-Id: admin-test-001"
```

Actual Response — HTTP 200 (selected fields)

```

{
  "id": "91c99565-5293-4216-8902-929e57b9678f",
  "public_key": "wgt_xc-58N7gSqa3zJ1RbGC10Ht5",
  "status": "published",
  "published_at": "2026-11-12T19:47:23+00:00",
  "disabled_at": null
}
```

Result: Widget published successfully, preserving its public key and configuration.

## **API 4 — Retrieve Public Widget Configuration**

Passed

Endpoint: `GET /v2/public/widgets/{public_key}`

Purpose: Returns the published widget's branding, configuration, navigation and embedding permissions to the frontend.

cURL

```

curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5"
```

Actual Response — HTTP 200 (selected fields)

```

{
  "key": "wgt_xc-58N7gSqa3zJ1RbGC10Ht5",
  "name": "Kokomo Wanderlust Booking Widget",
  "widget_type": "item_grid",
  "settings": {
    "default_region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
    "columns": 3,
    "show_prices": true,
    "show_descriptions": true,
    "button_label": "Book Now",
    "embed_height": 750,
    "category_labels": {}
  },
  "navigation": [
    "region",
    "experience",
    "offering",
    "details"
  ],
  "embedding": {
    "allowed_origins": ["http://localhost:3000"],
    "frame_ancestors": "'self' http://localhost:3000"
  }
}
```

Result: Public widget configuration retrieved successfully without a company header. Branding and navigation were also returned.

## **API 5 — Retrieve Public Regions**

Passed

Endpoint: `GET /v2/public/widgets/{public_key}/regions`

Purpose: Displays regions containing sellable offerings permitted by the selected widget.

cURL

```

curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/regions"
```

Actual Response — HTTP 200

```

{
  "regions": [
    {
      "id": "ac162bc2-75dc-4682-969d-7926862bd28d",
      "name": "Miami",
      "image": null,
      "latitude": 27.3364,
      "longitude": -82.5307,
      "offering_count": 1,
      "category_count": 1
    }
  ]
}
```

Result: Miami returned with one offering and one category. Region image is currently missing.

## **API 6 — Retrieve Experience Categories**

Passed

Endpoint: `GET /v2/public/widgets/{public_key}/regions/{region_id}/categories`

Purpose: Retrieves experience categories available within the selected region.

cURL

```

curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/regions/ac162bc2-75dc-4682-969d-7926862bd28d/categories"
```

Actual Response — HTTP 200

```

{
  "region": {
    "id": "ac162bc2-75dc-4682-969d-7926862bd28d",
    "name": "Miami"
  },
  "categories": [
    {
      "key": "private_charter",
      "label": "Private Charter",
      "offering_count": 1,
      "image": {
        "url": "/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/media/tour_type/7bec021a-95e4-44d8-81db-0c43c4353060",
        "alt_text": "Guests enjoying a private half-day yacht charter"
      }
    }
  ]
}
```

Result: Private Charter category successfully returned with its image URL and offering count.

## **API 7 — Retrieve Yacht Offerings**

Passed

Endpoint: `GET /v2/public/widgets/{public_key}/offerings`

Purpose: Lists yacht experiences filtered by region and category.

cURL

```

curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/offerings?region_id=ac162bc2-75dc-4682-969d-7926862bd28d&category=private_charter"
```

Actual Response — HTTP 200 (selected fields)

```

{
  "total": 1,
  "limit": 24,
  "offset": 0,
  "offerings": [
    {
      "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
      "title": "Private Half-Day Charter aboard Wanderlust",
      "subtitle": "Wanderlust",
      "description": null,
      "duration_minutes": 240,
      "duration_label": "4 hours",
      "starting_price": null,
      "capacity": {
        "min_party_size": 2,
        "max_party_size": 12
      },
      "category": {
        "key": "private_charter",
        "label": "Private Charter"
      },
      "yacht": {
        "id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",
        "name": "Wanderlust"
      }
    }
  ]
}
```

Result: Wanderlust correctly returned under Miami and Private Charter. Starting price and description are currently `null`.

## **API 8 — Retrieve Yacht Offering Details**

Passed

Endpoint: `GET /v2/public/widgets/{public_key}/offerings/{offering_id}`

Purpose: Retrieves the complete yacht offering information required for the details page.

cURL

```

curl -X GET \
  "http://127.0.0.1:8000/v2/public/widgets/wgt_xc-58N7gSqa3zJ1RbGC10Ht5/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f"
```

Actual Response — HTTP 200 (selected fields)

```

{
  "offering_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",
  "title": "Private Half-Day Charter aboard Wanderlust",
  "description": null,
  "category": {
    "key": "private_charter",
    "label": "Private Charter"
  },
  "duration_minutes": 240,
  "duration_label": "4 hours",
  "durations": [],
  "capacity": {
    "min_party_size": 2,
    "max_party_size": 12,
    "yacht_max_guests": 12
  },
  "charter_mode": "exclusive",
  "starting_price": null,
  "meeting_point": {
    "name": "Miami Test Marina",
    "latitude": 25.7617,
    "longitude": -80.1918,
    "kind": "departure_marina"
  },
  "season": {
    "starts_on": "2026-10-01",
    "ends_on": "2027-12-31"
  },
  "yacht": {
    "id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",
    "name": "Wanderlust",
    "capacity_max_guests": 12,
    "category": "Sailing Catamaran",
    "specifications": {
      "length_ft": 42,
      "beam_ft": 23,
      "draft_ft": 4,
      "builder": "BALI",
      "year_built": 2021,
      "cabins": 4,
      "heads": 4
    },
    "amenities": [
      {
        "name": "Snorkel Gear",
        "icon": null,
        "group": "water_toys",
        "quantity": null,
        "note": null
      }
    ]
  },
  "add_ons": []
}
```

Additional information returned: Cover image, two gallery images and one pickup location, Marina Jack.

Result: Yacht details retrieved successfully, including photos, specifications, amenities, capacity, meeting point and season information.

## **API 9 — Update Booking Widget**

Passed

Endpoint: `PATCH /v2/admin/widgets/{widget_id}`

Purpose: Updates widget settings or branding without replacing the complete configuration.

cURL — Branding Update

```

curl -X PATCH \
  "http://127.0.0.1:8000/v2/admin/widgets/91c99565-5293-4216-8902-929e57b9678f" \
  -H "Content-Type: application/json" \
  -H "X-Company-Id: be-co-kokomo" \
  -H "X-Actor-Id: admin-test-001" \
  -d '{
    "branding": {
      "accent_color": "#FFAA00"
    }
  }'
```

Actual Response — HTTP 200 (selected fields)

```

{
  "id": "91c99565-5293-4216-8902-929e57b9678f",
  "status": "published",
  "settings": {
    "default_region_id": "ac162bc2-75dc-4682-969d-7926862bd28d",
    "columns": 3,
    "show_prices": true,
    "show_descriptions": true,
    "button_label": "Book Now",
    "embed_height": 750,
    "category_labels": {}
  },
  "branding": {
    "brand_name": "Kokomo Charters",
    "primary_color": "#037ef9",
    "accent_color": "#ffaa00"
  },
  "css_variables": {
    "--aq-primary": "#037ef9",
    "--aq-accent": "#ffaa00"
  },
  "updated_at": "2026-11-12T20:08:57+00:00"
}
```

Result: Accent color successfully updated while other widget settings remained unchanged.

# **3\. Implemented Endpoints — Not Yet Tested**

The following endpoints have been implemented according to the backend report and are visible in Swagger, but we have not completed live testing for them.

| Method | Endpoint | Functionality | Status |
| ----- | ----- | ----- | ----- |
| GET | `/v2/admin/widgets` | Lists company widgets with optional status/type filters | Implemented |
| GET | `/v2/admin/widgets/{widget_id}` | Retrieves complete admin widget configuration | Implemented |
| DELETE | `/v2/admin/widgets/{widget_id}` | Deletes a draft or disabled widget; rejects published widgets | Implemented |
| POST | `/v2/admin/widgets/{widget_id}/disable` | Disables a published widget and prevents public access | Implemented |
| GET | `/v2/public/widgets/{public_key}/media/{kind}/{media_id}` | Serves permitted yacht, experience, or region images | Implemented |

The three widget types are `book_button`, `item_grid`, and `calendar`.

Additional untested checks include pagination, category-label overrides, display-setting changes, invalid input handling, tenant isolation, and disabling/republishing.

Note: `/v2/admin/widgets/{widget_id}/embed` was removed in the updated backend implementation and is not part of the current API set.

# **4\. Region Media APIs — Implemented**

These endpoints were added so operators can upload and manage images for regions such as Miami, Sarasota and Tampa.

They support the region cards displayed on the first screen of the booking widget.

| Method | Endpoint | Functionality | Status |
| ----- | ----- | ----- | ----- |
| POST | `/v2/admin/regions/{region_id}/media` | Upload JPG/PNG region photos | Implemented, not tested |
| GET | `/v2/admin/regions/{region_id}/media` | List photos associated with a region | Implemented, not tested |
| PATCH | `/v2/admin/region-media/{media_id}` | Update region photo information | Implemented, not tested |
| DELETE | `/v2/admin/region-media/{media_id}` | Delete a region photo | Implemented, not tested |

The upload endpoint supports a maximum file size of 10 MB, according to the developer's testing instructions.

The public regions API already returns an `image` field, but Miami currently returns:

```
"image": null
```

A region photo must be uploaded before the frontend can display it.

# **5\. Phase 1 Test Summary**

| Area | Current Result |
| ----- | ----- |
| Widget creation | Passed |
| Draft visibility protection | Passed |
| Widget publishing | Passed |
| Public widget configuration | Passed |
| Region browsing | Passed |
| Experience category browsing | Passed |
| Yacht offering browsing | Passed |
| Yacht details | Passed |
| Widget branding updates | Passed |
| Region image management | Implemented; not tested |
| Public image delivery | Implemented; not tested |
| Disable/delete operations | Implemented; not tested |
| Tenant isolation | Implemented; live verification pending |

