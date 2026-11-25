### **POST `/v2/admin/blackouts`**

This endpoint allows an admin to block a yacht from being booked for a specific date or time period, even if availability slots already exist.

### **Example — Wanderlust**

Suppose Wanderlust operates every day from January 1 to October 14, 2027\.

But the owner needs the yacht for private use on January 15, 16 and 17\.

Using the Blackout POST endpoint, the admin can block those three days.

curl \-X 'POST' \\

  'http\://127.0.0.1:8000/v2/admin/blackouts' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' \\

  \-H 'Content-Type: application/json' \\

  \-d '

{

  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

  "starts\_at": "2027-01-15T00:00:00-05:00",

  "ends\_at": "2027-01-18T00:00:00-05:00",

  "reason": "Yacht unavailable for private use \- API testing"

}

' 

Response 

{

  "id": "ebb9f2e1-b31a-42ed-a197-67a6fe259b92",

  "affected\_slots": \[

    {

      "availability\_id": "c4731379-cf5e-4fde-852b-a2ec92d53809",

      "starts\_at": "2027-01-15T14:00:00+00:00",

      "ends\_at": "2027-01-15T18:00:00+00:00",

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "status": "open"

    },

    {

      "availability\_id": "e835d47f-edb3-426f-a157-c7dd4dc39b70",

      "starts\_at": "2027-01-16T14:00:00+00:00",

      "ends\_at": "2027-01-16T18:00:00+00:00",

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "status": "open"

    },

    {

      "availability\_id": "024e00a8-6ffb-48c6-8a77-1a8e8a5662d0",

      "starts\_at": "2027-01-17T14:00:00+00:00",

      "ends\_at": "2027-01-17T18:00:00+00:00",

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "status": "open"

    }

  \],

  "affected\_confirmed\_guests": 0,

  "message": "3 slot(s) become unbookable. No confirmed bookings affected."

} 

**GET**

[/v2/admin/blackouts](http://127.0.0.1:8000/docs#/admin-availability/list_blackouts_v2_admin_blackouts_get)

List Blackouts

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/admin/blackouts' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

Response 

\[

  {

    "id": "ebb9f2e1-b31a-42ed-a197-67a6fe259b92",

    "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

    "starts\_at": "2027-01-15T05:00:00+00:00",

    "ends\_at": "2027-01-18T05:00:00+00:00",

    "reason": "Yacht unavailable for private use \- API testing"

  }

\] 

**DELETE**

[/v2/admin/blackouts/{blackout\_id}](http://127.0.0.1:8000/docs#/admin-availability/delete_blackout_v2_admin_blackouts__blackout_id__delete)

Delete Blackout

### **POST `/v2/admin/maintenance-windows`**

This endpoint allows an admin to block a yacht for maintenance or repairs, so customers cannot book it during that period.

### **Example — Wanderlust**

Suppose Wanderlust operates every day, but it needs engine servicing from January 20–22, 2027\.

The admin creates a maintenance window for those three days.

curl \-X 'POST' \\

  'http\://127.0.0.1:8000/v2/admin/maintenance-windows' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' \\

  \-H 'Content-Type: application/json' \\

  \-d '

{

  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

  "starts\_at": "2027-01-20T00:00:00-05:00",

  "ends\_at": "2027-01-23T00:00:00-05:00",

  "reason": "Scheduled engine maintenance \- API testing",

  "blocks\_bookings": true

}

' 

Response 

{

  "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3",

  "affected\_slots": \[

    {

      "availability\_id": "55043302-b5f5-4623-8b6c-f97fb36a5adf",

      "starts\_at": "2027-01-20T14:00:00+00:00",

      "ends\_at": "2027-01-20T18:00:00+00:00",

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "status": "open"

    },

    {

      "availability\_id": "66cf105b-3cac-4777-88d8-7a848096a05e",

      "starts\_at": "2027-01-21T14:00:00+00:00",

      "ends\_at": "2027-01-21T18:00:00+00:00",

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "status": "open"

    },

    {

      "availability\_id": "c93cc614-26d4-41dd-b6da-2571f10ab387",

      "starts\_at": "2027-01-22T14:00:00+00:00",

      "ends\_at": "2027-01-22T18:00:00+00:00",

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "status": "open"

    }

  \],

  "affected\_confirmed\_guests": 0,

  "message": "3 slot(s) become unbookable. No confirmed bookings affected."

} 

**GET**

[/v2/admin/maintenance-windows](http://127.0.0.1:8000/docs#/admin-availability/list_maintenance_windows_v2_admin_maintenance_windows_get)

List Maintenance Windows

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/admin/maintenance-windows' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

Response 

\[

  {

    "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3",

    "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

    "starts\_at": "2027-01-20T05:00:00+00:00",

    "ends\_at": "2027-01-23T05:00:00+00:00",

    "kind": "scheduled",

    "reason": "Scheduled engine maintenance \- API testing",

    "status": "planned",

    "blocks\_bookings": true

{  
  "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3",  
  "affected\_slots": \[  
    {  
      "availability\_id": "55043302-b5f5-4623-8b6c-f97fb36a5adf",  
      "starts\_at": "2027-01-20T14:00:00+00:00",  
      "ends\_at": "2027-01-20T18:00:00+00:00",  
      "capacity\_confirmed": 0,  
      "capacity\_held": 0,  
      "status": "open"  
    },  
    {  
      "availability\_id": "66cf105b-3cac-4777-88d8-7a848096a05e",  
      "starts\_at": "2027-01-21T14:00:00+00:00",  
      "ends\_at": "2027-01-21T18:00:00+00:00",  
      "capacity\_confirmed": 0,  
      "capacity\_held": 0,  
      "status": "open"  
    },  
    {  
      "availability\_id": "c93cc614-26d4-41dd-b6da-2571f10ab387",  
      "starts\_at": "2027-01-22T14:00:00+00:00",  
      "ends\_at": "2027-01-22T18:00:00+00:00",  
      "capacity\_confirmed": 0,  
      "capacity\_held": 0,  
      "status": "open"  
    }  
  \],  
  "affected\_confirmed\_guests": 0,  
  "message": "3 slot(s) become unbookable. No confirmed bookings affected."  
}

## **Verify Maintenance Blocks Booking**

**Now we'll test whether Aquasync prevents customers from booking Wanderlust during its maintenance period.**

**Endpoint: `GET /v2/admin/availabilities/{availability_id}/explain`**

### **1\. Enter Parameters**

**We'll check the availability on January 20, 2027, which falls within our maintenance period.**

| Parameter | Value |
| ----- | ----- |
| **`availability_id`** | **January 20 availability ID** |
| **`party_size`** | **`2`** |
| **`X-Company-Id`** | **`be-co-kokomo`** |

**To get the January 20 availability ID, use `GET /v2/admin/availabilities` and find the record with `starts_at_local` on `2027-01-20`.**

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/availabilities/55043302-b5f5-4623-8b6c-f97fb36a5adf/explain?party\_size=2' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "availability\_id": "55043302-b5f5-4623-8b6c-f97fb36a5adf",  
  "party\_size": 2,  
  "bookable": false,  
  "reason\_code": "VESSEL\_IN\_MAINTENANCE",  
  "all\_failures": \[  
    "VESSEL\_IN\_MAINTENANCE"  
  \],  
  "capacity\_remaining": 12,  
  "evaluated\_at": "2026-10-24T22:54:29.075517+00:00",  
  "crew": {  
    "feasible": true,  
    "unconstrained": false,  
    "required": \[  
      \[  
        "captain",  
        1  
      \]  
    \],  
    "available": \[  
      \[  
        "captain",  
        1  
      \]  
    \],  
    "shortfalls": \[\],  
    "contested": false,  
    "candidates\_considered": 1,  
    "reasons\_excluded": {},  
    "detail": null  
  },  
  "inputs": {  
    "slot\_status": "open",  
    "charter\_mode": "exclusive",  
    "capacity\_total": 12,  
    "capacity\_confirmed": 0,  
    "capacity\_held": 0,  
    "expired\_held\_units": 0,  
    "has\_blocking\_maintenance": true,  
    "has\_blackout": false,  
    "has\_conflicting\_vessel\_reservation": false,  
    "crew\_is\_feasible": true,  
    "resources\_are\_available": true,  
    "timezone": "America/New\_York",  
    "cutoff\_minutes": 1440,  
    "booking\_window\_days": 365  
  }  
}

##### **Response headers**

## **1\. PATCH `/v2/admin/maintenance-windows/{id}`**

**Purpose: Update an existing yacht maintenance schedule.**

**For example, Wanderlust was scheduled for engine maintenance from January 20–22, 2027, but the repairs will take one extra day.**

**Instead of creating a new maintenance window, the admin can update the existing one.**

## **2\. DELETE `/v2/admin/maintenance-windows/{id}`**

**Purpose: Remove an existing maintenance window.**

**For example, Wanderlust's engine repairs are cancelled, so the admin no longer needs to block those dates.**

**How it works:**

1. **Enter the maintenance window's `id`.**  
2. **Execute the DELETE endpoint.**  
3. **The maintenance restriction is removed.**  
4. **Those dates may become bookable again, provided there are no other restrictions.**

