## **`POST /v2/bookings`**

Purpose: Create an actual yacht charter reservation for a customer.

Unlike the Quote API, this endpoint creates a booking record and may reserve availability.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/bookings' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "party\_size": 2,  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "starts\_at": "2027-08-15T13:00:00Z",  
  "ends\_at": "2027-08-15T17:00:00Z",  
  "duration\_minutes": 240,  
  "capacity\_total": 12,  
  "charter\_mode": "exclusive",  
  "status": "hold",  
  "currency": "usd",  
  "deposit\_due\_cents": 130010,  
  "price\_lines": \[  
    {  
      "label": "Wanderlust Half-Day Charter",  
      "amount\_cents": 250000,  
      "kind": "base",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "taxable": true,  
      "sort\_order": 0  
    },  
    {  
      "label": "Service Fee",  
      "amount\_cents": 1500,  
      "kind": "fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "taxable": true,  
      "sort\_order": 200  
    },  
    {  
      "label": "Test Charter Tax (6%)",  
      "amount\_cents": 13581,  
      "kind": "tax",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 13581,  
      "taxable": true,  
      "sort\_order": 400  
    },  
    {  
      "label": "Sales Tax (8.875%)",  
      "amount\_cents": 20089,  
      "kind": "tax",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 20089,  
      "taxable": true,  
      "sort\_order": 401  
    },  
    {  
      "label": "WANDER10 Discount",  
      "amount\_cents": \-25150,  
      "kind": "discount",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": \-25150,  
      "taxable": true,  
      "sort\_order": 500  
    }  
  \],  
  "source": "admin",  
  "notes": "Wanderlust test booking \- captain assignment pending"  
}  
' 

Response 

{  
  "id": "1231cf16-08d1-4422-8927-ec73f805db51",  
  "company\_id": "be-co-kokomo",  
  "reference": "BK-1004",  
  "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "starts\_at": "2027-08-15T13:00:00+00:00",  
  "ends\_at": "2027-08-15T17:00:00+00:00",  
  "party\_size": 2,  
  "charter\_mode": "exclusive",  
  "pickup\_location\_id": null,  
  "status": "hold",  
  "currency": "usd",  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "customer\_name": "test",  
  "customer\_email": "test",  
  "customer\_phone": "+19415550101",  
  "source": "admin",  
  "notes": "Wanderlust test booking \- captain assignment pending",  
  "quote\_id": null,  
  "hold\_token": null,  
  "vessel\_reservation\_id": "1d1bc36b-7f58-4c35-9f90-51ffdae8f31c",  
  "confirmed\_at": null,  
  "cancelled\_at": null,  
  "cancellation\_reason": null,  
  "cancellation\_note": null,  
  "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
  "created\_by": null,  
  "created\_at": "2026-10-20T19:56:10.488000+00:00",  
  "updated\_at": "2026-10-20T19:56:10.488000+00:00",  
  "money": {  
    "currency": "usd",  
    "total\_cents": 260020,  
    "deposit\_due\_cents": 130010,  
    "paid\_cents": 0,  
    "balance\_cents": 260020,  
    "payment\_state": "unpaid",  
    "deposit\_satisfied": false  
  },  
  "price\_lines": \[  
    {  
      "id": "23548cf6-4c7e-4643-afbc-1a4f4058f7ad",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 0,  
      "kind": "base",  
      "label": "Wanderlust Half-Day Charter",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "amount\_cents": 250000,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:11.093000+00:00"  
    },  
    {  
      "id": "7321b191-3b49-4e8a-819b-9ca70f2c4905",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 200,  
      "kind": "fee",  
      "label": "Service Fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "amount\_cents": 1500,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:11.402000+00:00"  
    },  
    {  
      "id": "dc22d548-e4cb-42aa-8c46-603b010e6b7f",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 400,  
      "kind": "tax",  
      "label": "Test Charter Tax (6%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 13581,  
      "amount\_cents": 13581,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:11.721000+00:00"  
    },  
    {  
      "id": "58fd83ec-27ff-4e7c-9dfc-20aceb564cb3",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 401,  
      "kind": "tax",  
      "label": "Sales Tax (8.875%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 20089,  
      "amount\_cents": 20089,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:12.015000+00:00"  
    },  
    {  
      "id": "afdbfe51-8e2a-4340-babe-d06b289a9cb8",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 500,  
      "kind": "discount",  
      "label": "WANDER10 Discount",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": \-25150,  
      "amount\_cents": \-25150,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:12.314000+00:00"  
    }  
  \]  
} 

As now captain is not assign to this booking and status of this booking in hold so we’ll first assign this booking a captain and then will change status of this booking using status endpoint  endpoint of the booking  
**POST**  
[/v2/admin/bookings/{booking\_id}/assignments](http://127.0.0.1:8000/docs#/admin-crew/create_assignment_v2_admin_bookings__booking_id__assignments_post)  
Create Assignment

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/bookings/1231cf16-08d1-4422-8927-ec73f805db51/assignments' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "assignee\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "role": "captain"  
}  
'   
Response 

{  
  "id": "16152964-5872-4abe-a59d-d8ac0fa8b4b2",  
  "company\_id": "be-co-kokomo",  
  "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
  "assignee\_type": "crew",  
  "assignee\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "role": "captain",  
  "status": "proposed",  
  "starts\_at": "2027-08-15T13:00:00+00:00",  
  "ends\_at": "2027-08-15T18:00:00+00:00",  
  "offered\_at": null,  
  "responded\_at": null,  
  "released\_at": null,  
  "replaced\_assignment\_id": null,  
  "note": null,  
  "created\_by": null,  
  "created\_at": "2026-10-20T20:04:47+00:00",  
  "updated\_at": "2026-10-20T20:04:47+00:00"  
} 

**POST**  
[/v2/bookings/{booking\_id}/status](http://127.0.0.1:8000/docs#/bookings/change_status_v2_bookings__booking_id__status_post)  
Change Status

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/bookings/1231cf16-08d1-4422-8927-ec73f805db51/status' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "status": "confirmed"  
}'   
Response 

{  
  "id": "1231cf16-08d1-4422-8927-ec73f805db51",  
  "company\_id": "be-co-kokomo",  
  "reference": "BK-1004",  
  "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "starts\_at": "2027-08-15T13:00:00+00:00",  
  "ends\_at": "2027-08-15T17:00:00+00:00",  
  "party\_size": 2,  
  "charter\_mode": "exclusive",  
  "pickup\_location\_id": null,  
  "status": "confirmed",  
  "currency": "usd",  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "customer\_name": "test",  
  "customer\_email": "test",  
  "customer\_phone": "+19415550101",  
  "source": "admin",  
  "notes": "Wanderlust test booking \- captain assignment pending",  
  "quote\_id": null,  
  "hold\_token": null,  
  "vessel\_reservation\_id": "1d1bc36b-7f58-4c35-9f90-51ffdae8f31c",  
  "confirmed\_at": "2026-10-20T20:26:07.789000+00:00",  
  "cancelled\_at": null,  
  "cancellation\_reason": null,  
  "cancellation\_note": null,  
  "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
  "created\_by": null,  
  "created\_at": "2026-10-20T19:56:10.488000+00:00",  
  "updated\_at": "2026-10-20T20:26:06.824000+00:00",  
  "money": {  
    "currency": "usd",  
    "total\_cents": 260020,  
    "deposit\_due\_cents": 130010,  
    "paid\_cents": 0,  
    "balance\_cents": 260020,  
    "payment\_state": "unpaid",  
    "deposit\_satisfied": false  
  },  
  "price\_lines": \[  
    {  
      "id": "23548cf6-4c7e-4643-afbc-1a4f4058f7ad",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 0,  
      "kind": "base",  
      "label": "Wanderlust Half-Day Charter",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "amount\_cents": 250000,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:11.093000+00:00"  
    },  
    {  
      "id": "7321b191-3b49-4e8a-819b-9ca70f2c4905",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 200,  
      "kind": "fee",  
      "label": "Service Fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "amount\_cents": 1500,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:11.402000+00:00"  
    },  
    {  
      "id": "dc22d548-e4cb-42aa-8c46-603b010e6b7f",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 400,  
      "kind": "tax",  
      "label": "Test Charter Tax (6%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 13581,  
      "amount\_cents": 13581,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:11.721000+00:00"  
    },  
    {  
      "id": "58fd83ec-27ff-4e7c-9dfc-20aceb564cb3",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 401,  
      "kind": "tax",  
      "label": "Sales Tax (8.875%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 20089,  
      "amount\_cents": 20089,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:12.015000+00:00"  
    },  
    {  
      "id": "afdbfe51-8e2a-4340-babe-d06b289a9cb8",  
      "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "sort\_order": 500,  
      "kind": "discount",  
      "label": "WANDER10 Discount",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": \-25150,  
      "amount\_cents": \-25150,  
      "taxable": true,  
      "created\_at": "2026-10-20T19:56:12.314000+00:00"  
    }  
  \]  
} 

# **Shared Charter API Testing Documentation**

Test Passed — Multiple Customer Seat Reservation

Test Date: October 21, 2026 Module: Availability, Holds, Customers, Bookings Test Type: Shared Charter — Multiple Customers Booking the Same Yacht Environment: Local FastAPI Backend (`http://127.0.0.1:8000`)

## **1\. Objective of This Test**

The purpose of this test is to verify that multiple customers can reserve seats on the same yacht, for the same date and departure, without exceeding its maximum capacity.

We are using the yacht Wanderlust, configured for a shared charter with a maximum capacity of 12 passengers.

For this scenario:

* Customer 1 has already booked 2 seats under BK-1006.  
* Customer 2 (test Michael Anderson) is reserving another 4 seats under BK-1007.  
* Both customers are using the same yacht, date, and availability.

### **Expected capacity distribution**

Wanderlust — 12 Seats

August 17, 2027

Customer 1: 2 confirmed

Customer 2: 4 held

6 available

## **2\. Endpoint 1 — Create Shared Charter Availability**

API: `POST /v2/admin/availabilities`

Purpose: This endpoint creates a departure for a particular offering. We configured the departure as `shared`, allowing multiple bookings to consume its available seats.

### **cURL Request**

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/availabilities' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
    "starts\_at": "2027-08-17T13:00:00Z",  
    "ends\_at": "2027-08-17T17:00:00Z",  
    "duration\_minutes": 240,  
    "capacity\_total": 12,  
    "charter\_mode": "shared"  
  }'

### **Response — Important Fields**

{  
  "id": "6c3122a1-373a-4e67-a152-9da094173123",  
  "charter\_mode": "shared",  
  "status": "open",  
  "capacity\_total": 12,  
  "capacity\_confirmed": 0,  
  "capacity\_held": 0,  
  "capacity\_remaining": 12,  
  "bookable": false,  
  "reason\_code": null  
}

### **Explanation**

| Field | Meaning |
| ----- | ----- |
| `offering_id` | Wanderlust's charter offering |
| `starts_at` | Departure starts at 9 AM Miami |
| `ends_at` | Departure ends at 1 PM Miami |
| `duration_minutes` | 240 minutes (4 hours) |
| `capacity_total` | 12 passenger seats |
| `charter_mode` | `shared` means different customers can reserve seats |

Test result: The availability was successfully created with 12 seats and no existing reservations.

One observation: The creation response had `bookable: false` despite `status: open` and 12 remaining seats. We subsequently created a successful hold, but the initial `bookable` value should be investigated separately if it continues to occur.

## **3\. Endpoint 2 — Create Availability Hold for 4 Seats**

API: `POST /v2/availabilities/{availability_id}/hold`

Purpose: This endpoint temporarily reserves selected seats so another customer cannot book those same seats during checkout.

### **cURL Request**

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/availabilities/6c3122a1-373a-4e67-a152-9da094173123/hold' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'Idempotency-Key: wanderlust-method2-test-004' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "party\_size": 4,  
    "ttl\_seconds": 900  
  }'

### **Actual Response**

{  
  "expires\_at": "2026-10-21T17:14:33.436342+00:00",  
  "hold\_token": "h\_wbHE1jkffRK2nh5Nej\_WgAbqYmY593kR",  
  "party\_size": 4,  
  "charter\_mode": "shared",  
  "capacity\_held": 4,  
  "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123",  
  "capacity\_remaining": 6,  
  "vessel\_reservation\_id": null  
}

### **Explanation**

The first customer had already reserved 2 seats. Therefore, 10 seats were available when the second customer started checkout.

The new hold reserved 4 additional seats.

| Capacity | Seats |
| ----- | ----- |
| Total capacity | 12 |
| Customer 1 already reserved | 2 |
| Customer 2 temporarily held | 4 |
| Remaining | 6 |

Why is `ttl_seconds: 900` used?

It gives the customer 15 minutes to complete the booking. If the token is not converted before expiration, its temporary reservation can be released through the hold-expiration mechanism.

Why do we use `Idempotency-Key`?

It identifies this hold-creation attempt so retrying the same request does not accidentally create multiple reservations.

Test result: The API successfully reserved only 4 additional seats, rather than locking the entire yacht.

## **4\. Endpoint 3 — Create a New Customer**

API: `POST /v2/customers`

Purpose: Every booking must be linked to a customer. We created a second customer to verify that separate customer records can book the same shared departure.

### **cURL Request**

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/customers' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "full\_name": " test Michael Anderson",  
    "email": "michael.anderson@example.com",  
    "phone": "+19415550102",  
    "marketing\_consent": false  
  }'

### **Actual Response**

{  
  "id": "ef299bfe-bf2b-49c7-b076-9df13087b4e7",  
  "company\_id": "be-co-kokomo",  
  "full\_name": "test Michael Anderson",  
  "email": "michael.anderson@example.com",  
  "phone": "+19415550102",  
  "company\_name": null,  
  "notes": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-21T16:57:41.253000+00:00",  
  "updated\_at": "2026-10-21T16:57:41.253000+00:00"  
}

### **Explanation**

The important field is:

`customer_id: ef299bfe-bf2b-49c7-b076-9df13087b4e7`

We use this Customer ID when creating the second booking.

Test result: The second customer was successfully created with `status: active`.

## **5\. Endpoint 4 — Convert Hold Token into Booking**

API: `POST /v2/bookings`

Purpose: This endpoint converts the temporary availability hold into a proper booking record.

In the recently updated Aquasync backend, we can now submit both:

{  
  "status": "hold",  
  "hold\_token": "h\_wbHE1jkffRK2nh5Nej\_WgAbqYmY593kR"  
}

The system creates the booking, transfers the seat reservation to that booking, and returns a Booking ID.

### **cURL Request**

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/bookings' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "customer\_id": "ef299bfe-bf2b-49c7-b076-9df13087b4e7",  
    "party\_size": 4,  
    "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123",  
    "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
    "starts\_at": "2027-08-17T13:00:00Z",  
    "ends\_at": "2027-08-17T17:00:00Z",  
    "duration\_minutes": 240,  
    "capacity\_total": 12,  
    "charter\_mode": "shared",  
    "status": "hold",  
    "currency": "usd",  
    "deposit\_due\_cents": 130010,  
    "price\_lines": \[  
      {  
        "label": "Wanderlust Shared Charter \- Test",  
        "amount\_cents": 250000,  
        "kind": "base",  
        "basis": "per\_charter",  
        "quantity": 1,  
        "unit\_amount\_cents": 250000,  
        "taxable": true,  
        "sort\_order": 0  
      },  
      {  
        "label": "Service Fee",  
        "amount\_cents": 1500,  
        "kind": "fee",  
        "basis": "per\_charter",  
        "quantity": 1,  
        "unit\_amount\_cents": 1500,  
        "taxable": true,  
        "sort\_order": 200  
      },  
      {  
        "label": "Test Charter Tax (6%)",  
        "amount\_cents": 13581,  
        "kind": "tax",  
        "basis": "flat",  
        "quantity": 1,  
        "unit\_amount\_cents": 13581,  
        "taxable": true,  
        "sort\_order": 400  
      },  
      {  
        "label": "Sales Tax (8.875%)",  
        "amount\_cents": 20089,  
        "kind": "tax",  
        "basis": "flat",  
        "quantity": 1,  
        "unit\_amount\_cents": 20089,  
        "taxable": true,  
        "sort\_order": 401  
      },  
      {  
        "label": "WANDER10 Discount",  
        "amount\_cents": \-25150,  
        "kind": "discount",  
        "basis": "flat",  
        "quantity": 1,  
        "unit\_amount\_cents": \-25150,  
        "taxable": true,  
        "sort\_order": 500  
      }  
    \],  
    "source": "admin",  
    "notes": "Second customer shared charter booking for 4 guests",  
    "hold\_token": "h\_wbHE1jkffRK2nh5Nej\_WgAbqYmY593kR"  
  }'

### **Actual Response — Important Fields**

The full response you provided includes booking metadata, the cancellation policy snapshot, payment information, and five saved price lines. The key fields are:

{  
  "id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
  "reference": "BK-1007",  
  "customer\_id": "ef299bfe-bf2b-49c7-b076-9df13087b4e7",  
  "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123",  
  "party\_size": 4,  
  "charter\_mode": "shared",  
  "status": "hold",  
  "currency": "usd",  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "customer\_name": "test Michael Anderson",  
  "hold\_token": "h\_wbHE1jkffRK2nh5Nej\_WgAbqYmY593kR",  
  "vessel\_reservation\_id": null,  
  "confirmed\_at": null,  
  "money": {  
    "currency": "usd",  
    "total\_cents": 260020,  
    "deposit\_due\_cents": 130010,  
    "paid\_cents": 0,  
    "balance\_cents": 260020,  
    "payment\_state": "unpaid",  
    "deposit\_satisfied": false  
  }  
}

### **Explanation**

| Field | Meaning |
| ----- | ----- |
| `reference: BK-1007` | Unique booking reference |
| `customer_id` | Booking belongs to the second customer |
| `party_size: 4` | Four passenger seats reserved |
| `charter_mode: shared` | The remaining seats can be booked by other customers |
| `status: hold` | Booking exists but is not confirmed yet |
| `hold_token` | Shows which temporary reservation was converted |
| `confirmed_at: null` | Captain assignment and confirmation are still pending |
| `total_cents: 260020` | Total booking price is \$2,600.20 |
| `deposit_due_cents: 130010` | Deposit due is \$1,300.10 |
| `payment_state: unpaid` | No payment has been recorded |

The \$2,600.20 amount was submitted using our earlier test price lines. It proves that the booking stored and calculated those lines, but does not verify correct shared-charter pricing for four passengers.

Test result: The new hold-token conversion functionality worked. The second customer received a valid Booking ID, and the converted booking remains in `hold` status without requiring immediate captain assignment.

## **6\. Endpoint 5 — Verify Updated Shared Charter Capacity**

API: `GET /v2/availabilities/{availability_id}`

Purpose: This endpoint allows us to check how many seats are confirmed, held, and available on a departure.

### **Actual Response — Important Fields**

{  
  "id": "6c3122a1-373a-4e67-a152-9da094173123",  
  "charter\_mode": "shared",  
  "status": "open",  
  "capacity\_total": 12,  
  "capacity\_confirmed": 2,  
  "capacity\_held": 4,  
  "capacity\_remaining": 6,  
  "bookable": false,  
  "reason\_code": null,  
  "reason\_detail": null  
}

### **What this proves**

| Capacity field | Value | Explanation |
| ----- | ----- | ----- |
| `capacity_total` | 12 | Maximum seats on Wanderlust |
| `capacity_confirmed` | 2 | Customer 1's confirmed seats |
| `capacity_held` | 4 | Customer 2's booking in hold status |
| `capacity_remaining` | 6 | Seats still available |
| `status` | `open` | Departure has not reached full capacity |

The seat calculation is:

$12-2-4=6$

This demonstrates that the shared-charter capacity calculation is correct for these two bookings.

One observation to investigate: `bookable` is `false` even though the slot is open and six seats remain. This may depend on the default bookability check, and should be verified using the availability explanation endpoint with a specific `party_size`. It does not invalidate the successful four-seat hold and booking conversion.

## **7\. Final Test Results**

| Test Scenario | Result |
| ----- | ----- |
| Create a shared availability with 12 seats | Passed |
| First customer reserves 2 seats | Confirmed by final capacity |
| Second customer creates an independent customer record | Passed |
| Second customer generates a hold for 4 seats | Passed |
| Convert the Hold Token into a Booking Hold | Passed |
| Preserve correct seat counts after conversion | Passed |
| Remaining capacity equals 6 seats | Passed |
| Assign captain to BK-1007 | Not yet tested |
| Confirm BK-1007 | Not yet tested |
| Verify another customer can book the six remaining seats | Not yet tested |

## **8\. Conclusion**

The shared-charter multiple-customer capacity test has been successful for the steps executed.

Both bookings use the same Wanderlust departure on August 17, 2027:

* BK-1006: Customer 1, 2 confirmed seats.  
* BK-1007: Customer 2, 4 held seats.

The system correctly reports 6 remaining seats, demonstrating that it supports reservations from multiple customers without locking the entire yacht.

Most importantly, the updated Hold Token → Booking Hold workflow is functioning: a temporary four-seat reservation was converted into a persisted booking without double-counting its seats.

### **What we should test next**

Our next test should be to assign a captain to BK-1007, confirm it, and verify that `capacity_confirmed` increases from 2 to 6 while `capacity_held` decreases from 4 to 0\.

This will complete the Method 2 workflow for the second customer.

**GET**  
[/v2/bookings](http://127.0.0.1:8000/docs#/bookings/list_bookings_v2_bookings_get)  
List Bookings

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/bookings?limit=100\&offset=0' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

{  
  "bookings": \[  
    {  
      "id": "cf162300-741c-4180-9067-687a3b56e048",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1006",  
      "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
      "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "starts\_at": "2027-08-17T13:00:00+00:00",  
      "ends\_at": "2027-08-17T17:00:00+00:00",  
      "party\_size": 2,  
      "charter\_mode": "shared",  
      "pickup\_location\_id": null,  
      "status": "confirmed",  
      "currency": "usd",  
      "total\_cents": 260020,  
      "deposit\_due\_cents": 130010,  
      "customer\_name": "test",  
      "customer\_email": "test",  
      "customer\_phone": "+19415550101",  
      "source": "admin",  
      "notes": "Testing shared charter hold token conversion \- captain assignment pending",  
      "quote\_id": null,  
      "hold\_token": "h\_KUKwNN-B2\_ETb\_BmD8Dg9ZxjY0rtmxiu",  
      "vessel\_reservation\_id": null,  
      "confirmed\_at": "2026-10-21T16:53:03.585000+00:00",  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
      "created\_by": null,  
      "created\_at": "2026-10-21T16:42:34.304000+00:00",  
      "updated\_at": "2026-10-21T16:53:03.178000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 260020,  
        "deposit\_due\_cents": 130010,  
        "paid\_cents": 0,  
        "balance\_cents": 260020,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": false  
      }  
    },  
    {  
      "id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1007",  
      "customer\_id": "ef299bfe-bf2b-49c7-b076-9df13087b4e7",  
      "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "starts\_at": "2027-08-17T13:00:00+00:00",  
      "ends\_at": "2027-08-17T17:00:00+00:00",  
      "party\_size": 4,  
      "charter\_mode": "shared",  
      "pickup\_location\_id": null,  
      "status": "hold",  
      "currency": "usd",  
      "total\_cents": 260020,  
      "deposit\_due\_cents": 130010,  
      "customer\_name": "test Michael Anderson",  
      "customer\_email": "michael.anderson@example.com",  
      "customer\_phone": "+19415550102",  
      "source": "admin",  
      "notes": "Second customer shared charter booking for 4 guests",  
      "quote\_id": null,  
      "hold\_token": "h\_wbHE1jkffRK2nh5Nej\_WgAbqYmY593kR",  
      "vessel\_reservation\_id": null,  
      "confirmed\_at": null,  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
      "created\_by": null,  
      "created\_at": "2026-10-21T17:01:02.988000+00:00",  
      "updated\_at": "2026-10-21T17:01:02.988000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 260020,  
        "deposit\_due\_cents": 130010,  
        "paid\_cents": 0,  
        "balance\_cents": 260020,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": false  
      }  
    },  
    {  
      "id": "139d27d6-b9fb-4f12-b031-273522568552",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1005",  
      "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
      "availability\_id": "cd9b6922-1201-4aba-9bd0-df52c45c7b2e",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "starts\_at": "2027-08-16T13:00:00+00:00",  
      "ends\_at": "2027-08-16T17:00:00+00:00",  
      "party\_size": 2,  
      "charter\_mode": "exclusive",  
      "pickup\_location\_id": null,  
      "status": "confirmed",  
      "currency": "usd",  
      "total\_cents": 260020,  
      "deposit\_due\_cents": 130010,  
      "customer\_name": "test",  
      "customer\_email": "test",  
      "customer\_phone": "+19415550101",  
      "source": "admin",  
      "notes": "Method 2 hold-token conversion test; captain assignment pending",  
      "quote\_id": null,  
      "hold\_token": "h\_MXA2oOAdUnlPhusECqj89VvhFZOmy7\_5",  
      "vessel\_reservation\_id": "646f9777-4800-4799-99ee-7aaf5c63f057",  
      "confirmed\_at": "2026-10-21T16:26:14.381000+00:00",  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
      "created\_by": null,  
      "created\_at": "2026-10-21T16:08:47.230000+00:00",  
      "updated\_at": "2026-10-21T16:26:12.935000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 260020,  
        "deposit\_due\_cents": 130010,  
        "paid\_cents": 0,  
        "balance\_cents": 260020,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": false  
      }  
    },  
    {  
      "id": "1231cf16-08d1-4422-8927-ec73f805db51",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1004",  
      "customer\_id": "4d107a96-7a9a-48b3-bc8c-656653a33f5c",  
      "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
      "starts\_at": "2027-08-15T13:00:00+00:00",  
      "ends\_at": "2027-08-15T17:00:00+00:00",  
      "party\_size": 2,  
      "charter\_mode": "exclusive",  
      "pickup\_location\_id": null,  
      "status": "confirmed",  
      "currency": "usd",  
      "total\_cents": 260020,  
      "deposit\_due\_cents": 130010,  
      "customer\_name": "test",  
      "customer\_email": "test",  
      "customer\_phone": "+19415550101",  
      "source": "admin",  
      "notes": "Wanderlust test booking \- captain assignment pending",  
      "quote\_id": null,  
      "hold\_token": null,  
      "vessel\_reservation\_id": "1d1bc36b-7f58-4c35-9f90-51ffdae8f31c",  
      "confirmed\_at": "2026-10-20T20:26:07.789000+00:00",  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
      "created\_by": null,  
      "created\_at": "2026-10-20T19:56:10.488000+00:00",  
      "updated\_at": "2026-10-20T20:26:06.824000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 260020,  
        "deposit\_due\_cents": 130010,  
        "paid\_cents": 0,  
        "balance\_cents": 260020,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": false  
      }  
    },  
    {  
      "id": "0d47f625-6043-4c13-a9a5-1d694e2d8a75",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1003",  
      "customer\_id": "443b8af4-7141-4805-b7e9-ee084dcb457c",  
      "availability\_id": "2e04be4a-138e-4cdf-b5e3-702a6465420d",  
      "offering\_id": "be-off-exclusive",  
      "yacht\_id": "be-yc-exclusive",  
      "tour\_type\_id": "be-tt-sunset",  
      "starts\_at": "2026-10-21T01:00:00+00:00",  
      "ends\_at": "2026-10-21T03:00:00+00:00",  
      "party\_size": 4,  
      "charter\_mode": "exclusive",  
      "pickup\_location\_id": null,  
      "status": "confirmed",  
      "currency": "usd",  
      "total\_cents": 100000,  
      "deposit\_due\_cents": 0,  
      "customer\_name": "Testuseransh",  
      "customer\_email": "test@example.com",  
      "customer\_phone": "+1 941 555 0100",  
      "source": "admin",  
      "notes": null,  
      "quote\_id": null,  
      "hold\_token": null,  
      "vessel\_reservation\_id": "f65ed7f1-77f7-48df-9fa0-15d7129f6868",  
      "confirmed\_at": "2026-09-20T10:24:14.011000+00:00",  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": null,  
      "created\_by": null,  
      "created\_at": "2026-09-20T10:24:14.011000+00:00",  
      "updated\_at": "2026-09-20T10:24:14.011000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 100000,  
        "deposit\_due\_cents": 0,  
        "paid\_cents": 0,  
        "balance\_cents": 100000,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": true  
      }  
    },  
    {  
      "id": "246c13ad-485d-44b0-87ba-48f26bc9467d",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1001",  
      "customer\_id": "9693a4df-e593-4687-b003-514201c926a1",  
      "availability\_id": "6061d3db-07d0-4628-9607-70907affb75d",  
      "offering\_id": "be-off-exclusive",  
      "yacht\_id": "be-yc-exclusive",  
      "tour\_type\_id": "be-tt-sunset",  
      "starts\_at": "2026-09-15T10:00:00+00:00",  
      "ends\_at": "2026-09-15T14:00:00+00:00",  
      "party\_size": 1,  
      "charter\_mode": "shared",  
      "pickup\_location\_id": null,  
      "status": "cancelled",  
      "currency": "usd",  
      "total\_cents": 0,  
      "deposit\_due\_cents": 0,  
      "customer\_name": "Dana Ruiz",  
      "customer\_email": "dana@example.com",  
      "customer\_phone": "+1-941-555-0134",  
      "source": "admin",  
      "notes": "Testing document workflow",  
      "quote\_id": null,  
      "hold\_token": null,  
      "vessel\_reservation\_id": null,  
      "confirmed\_at": "2026-09-07T20:37:16.986000+00:00",  
      "cancelled\_at": "2026-09-07T22:03:05.894000+00:00",  
      "cancellation\_reason": "weather",  
      "cancellation\_note": "test",  
      "cancellation\_policy\_snapshot": null,  
      "created\_by": "9693a4df-e593-4687-b003-514201c926a1",  
      "created\_at": "2026-09-07T20:37:16.986000+00:00",  
      "updated\_at": "2026-09-07T22:03:05.894000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 0,  
        "deposit\_due\_cents": 0,  
        "paid\_cents": 0,  
        "balance\_cents": 0,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": true  
      }  
    },  
    {  
      "id": "0a89310b-5bda-4452-9e9c-985797f26c72",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1002",  
      "customer\_id": "9693a4df-e593-4687-b003-514201c926a1",  
      "availability\_id": "6061d3db-07d0-4628-9607-70907affb75d",  
      "offering\_id": "be-off-exclusive",  
      "yacht\_id": "be-yc-exclusive",  
      "tour\_type\_id": "be-tt-sunset",  
      "starts\_at": "2026-09-15T10:00:00+00:00",  
      "ends\_at": "2026-09-15T14:00:00+00:00",  
      "party\_size": 3,  
      "charter\_mode": "shared",  
      "pickup\_location\_id": null,  
      "status": "confirmed",  
      "currency": "usd",  
      "total\_cents": 0,  
      "deposit\_due\_cents": 0,  
      "customer\_name": "Dana Ruiz",  
      "customer\_email": "dana@example.com",  
      "customer\_phone": "+1-941-555-0134",  
      "source": "admin",  
      "notes": "Testing document workflow",  
      "quote\_id": null,  
      "hold\_token": null,  
      "vessel\_reservation\_id": null,  
      "confirmed\_at": "2026-09-07T20:42:36.076000+00:00",  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": null,  
      "created\_by": "9693a4df-e593-4687-b003-514201c926a1",  
      "created\_at": "2026-09-07T20:42:36.076000+00:00",  
      "updated\_at": "2026-09-07T20:42:36.076000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 0,  
        "deposit\_due\_cents": 0,  
        "paid\_cents": 0,  
        "balance\_cents": 0,  
        "payment\_state": "unpaid",  
        "deposit\_satisfied": true  
      }  
    },  
    {  
      "id": "d2e99e64-9cef-4018-a708-2071aaf6051f",  
      "company\_id": "be-co-kokomo",  
      "reference": "BK-1000",  
      "customer\_id": "9693a4df-e593-4687-b003-514201c926a1",  
      "availability\_id": "56a4ceb1-7dd1-4caf-96e8-6905cc5e2036",  
      "offering\_id": "be-off-half-day-kokomo",  
      "yacht\_id": "be-yc-premium",  
      "tour\_type\_id": "be-tt-half-day-charter",  
      "starts\_at": "2026-08-25T14:00:00+00:00",  
      "ends\_at": "2026-08-25T18:00:00+00:00",  
      "party\_size": 10,  
      "charter\_mode": "exclusive",  
      "pickup\_location\_id": null,  
      "status": "confirmed",  
      "currency": "usd",  
      "total\_cents": 200000,  
      "deposit\_due\_cents": 50000,  
      "customer\_name": "Dana Ruiz",  
      "customer\_email": "dana@example.com",  
      "customer\_phone": "+1-941-555-0134",  
      "source": "admin",  
      "notes": null,  
      "quote\_id": null,  
      "hold\_token": null,  
      "vessel\_reservation\_id": "044d3ab1-b141-45bc-a2d3-560da21c7da4",  
      "confirmed\_at": "2026-08-20T10:14:39.912000+00:00",  
      "cancelled\_at": null,  
      "cancellation\_reason": null,  
      "cancellation\_note": null,  
      "cancellation\_policy\_snapshot": null,  
      "created\_by": null,  
      "created\_at": "2026-08-20T10:14:39.912000+00:00",  
      "updated\_at": "2026-08-20T10:14:39.912000+00:00",  
      "money": {  
        "currency": "usd",  
        "total\_cents": 200000,  
        "deposit\_due\_cents": 50000,  
        "paid\_cents": 140000,  
        "balance\_cents": 60000,  
        "payment\_state": "balance\_due",  
        "deposit\_satisfied": true  
      }  
    }  
  \]  
} 

**GET**  
[/v2/bookings/{booking\_id}](http://127.0.0.1:8000/docs#/bookings/get_booking_v2_bookings__booking_id__get)  
Get Booking

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/bookings/b6c24599-a5f2-49a3-b42b-0068948064f3' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
  "company\_id": "be-co-kokomo",  
  "reference": "BK-1007",  
  "customer\_id": "ef299bfe-bf2b-49c7-b076-9df13087b4e7",  
  "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "starts\_at": "2027-08-17T13:00:00+00:00",  
  "ends\_at": "2027-08-17T17:00:00+00:00",  
  "party\_size": 4,  
  "charter\_mode": "shared",  
  "pickup\_location\_id": null,  
  "status": "hold",  
  "currency": "usd",  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "customer\_name": "test Michael Anderson",  
  "customer\_email": "michael.anderson@example.com",  
  "customer\_phone": "+19415550102",  
  "source": "admin",  
  "notes": "Second customer shared charter booking for 4 guests",  
  "quote\_id": null,  
  "hold\_token": "h\_wbHE1jkffRK2nh5Nej\_WgAbqYmY593kR",  
  "vessel\_reservation\_id": null,  
  "confirmed\_at": null,  
  "cancelled\_at": null,  
  "cancellation\_reason": null,  
  "cancellation\_note": null,  
  "cancellation\_policy\_snapshot": "{\\"name\\": \\"Kokomo Standard 48-Hour Cancellation\\", \\"tiers\\": \[{\\"fee\_cents\\": 0, \\"applies\_to\\": \\"balance\_only\\", \\"refund\_percent\\": \\"100.000\\", \\"hours\_before\_start\\": 48}, {\\"fee\_cents\\": 5000, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"50.000\\", \\"hours\_before\_start\\": 24}, {\\"fee\_cents\\": 0, \\"applies\_to\\": \\"total\\", \\"refund\_percent\\": \\"0.000\\", \\"hours\_before\_start\\": 0}\], \\"source\\": \\"tour\_type\\", \\"deposit\\": {\\"policy\_id\\": \\"9aac749c-0a88-43bc-9830-979e8186a9d8\\", \\"deposit\_type\\": \\"percent\\", \\"due\_now\_cents\\": 130010, \\"is\_refundable\\": true}, \\"version\\": 1, \\"policy\_id\\": \\"d86cf4d7-6a63-4b14-894b-5588f9103c6f\\", \\"display\_text\\": \\"Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.\\", \\"snapshot\_version\\": 1, \\"weather\_treatment\\": \\"full\_refund\\"}",  
  "created\_by": null,  
  "created\_at": "2026-10-21T17:01:02.988000+00:00",  
  "updated\_at": "2026-10-21T17:01:02.988000+00:00",  
  "money": {  
    "currency": "usd",  
    "total\_cents": 260020,  
    "deposit\_due\_cents": 130010,  
    "paid\_cents": 0,  
    "balance\_cents": 260020,  
    "payment\_state": "unpaid",  
    "deposit\_satisfied": false  
  },  
  "price\_lines": \[  
    {  
      "id": "e4a1173d-cdff-447d-898e-ab5f6c50acd8",  
      "booking\_id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
      "sort\_order": 0,  
      "kind": "base",  
      "label": "Wanderlust Shared Charter \- Test",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "amount\_cents": 250000,  
      "taxable": true,  
      "created\_at": "2026-10-21T17:01:09.638000+00:00"  
    },  
    {  
      "id": "35558b35-e5b4-4056-86c9-385b3626ffe2",  
      "booking\_id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
      "sort\_order": 200,  
      "kind": "fee",  
      "label": "Service Fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "amount\_cents": 1500,  
      "taxable": true,  
      "created\_at": "2026-10-21T17:01:11.142000+00:00"  
    },  
    {  
      "id": "47085a3e-6cee-4747-b1ff-226c43f9d43b",  
      "booking\_id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
      "sort\_order": 400,  
      "kind": "tax",  
      "label": "Test Charter Tax (6%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 13581,  
      "amount\_cents": 13581,  
      "taxable": true,  
      "created\_at": "2026-10-21T17:01:11.461000+00:00"  
    },  
    {  
      "id": "de069598-f71e-456f-a250-b3669a70c786",  
      "booking\_id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
      "sort\_order": 401,  
      "kind": "tax",  
      "label": "Sales Tax (8.875%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": 20089,  
      "amount\_cents": 20089,  
      "taxable": true,  
      "created\_at": "2026-10-21T17:01:12.019000+00:00"  
    },  
    {  
      "id": "24cb6115-a132-427f-9290-3e22527ef5ca",  
      "booking\_id": "b6c24599-a5f2-49a3-b42b-0068948064f3",  
      "sort\_order": 500,  
      "kind": "discount",  
      "label": "WANDER10 Discount",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": \-25150,  
      "amount\_cents": \-25150,  
      "taxable": true,  
      "created\_at": "2026-10-21T17:01:12.379000+00:00"  
    }

  \],  
  "starts\_at\_local": "2027-08-17T09:00:00-04:00",  
  "ends\_at\_local": "2027-08-17T13:00:00-04:00",  
  "timezone": "America/New\_York"  
} 

**PATCH**  
[/v2/bookings/{booking\_id}](http://127.0.0.1:8000/docs#/bookings/update_booking_v2_bookings__booking_id__patch)  
Update Booking

##       **— Get Booking Timeline**

API: `GET /v2/bookings/{booking_id}/timeline`

### **1\. What is this endpoint for?**

This endpoint shows the activity history of a booking, helping the admin track what happened and when.

For example, for booking BK-1007, we want to see its recorded events, such as booking creation and any subsequent changes.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/bookings/b6c24599-a5f2-49a3-b42b-0068948064f3/timeline' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "timeline": \[  
    {  
      "id": "2965de80-7986-4296-82e6-02ffffc3019e",  
      "event": "BOOKING\_CREATED",  
      "from\_status": null,  
      "to\_status": "hold",  
      "detail": "Booking BK-1007 created for 4 guest(s).",  
      "metadata": {  
        "units": 4,  
        "availability\_id": "6c3122a1-373a-4e67-a152-9da094173123"  
      },  
      "actor\_id": null,  
      "occurred\_at": "2026-10-21T17:01:13.730000+00:00"  
    }  
  \]  
} 

## **Change Booking Status**

API: `POST /v2/bookings/{booking_id}/status`

Purpose: Change a booking from `hold` to `confirmed`, then later to `in_progress`, `completed`, or `cancelled`, subject to the allowed status transitions.

### **Test: Confirm BK-1007**

Booking ID: `b6c24599-a5f2-49a3-b42b-0068948064f3`

{  
  "status": "confirmed"  
}

## **Update Booking Price Lines**

API: `PUT /v2/bookings/{booking_id}/price-lines`

Purpose: Modify the price breakdown of an existing booking, including charter prices, fees, taxes, and discounts.

### **Example**

Suppose we want to add a \$100 service charge to BK-1007.

The existing booking total is \$2,600.20.

After adding \$100:

Illustrative total, assuming taxes and other lines remain unchanged

New total: \$2,700.20

