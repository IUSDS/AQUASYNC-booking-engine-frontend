## **`POST /v2/admin/availabilities`**

Feature: Create Availability for Wanderlust's Half-Day Charter

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/availabilities' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "starts\_at": "2027-08-15T09:00:00-04:00",  
  "ends\_at": "2027-08-15T13:00:00-04:00",  
  "capacity\_total": 12,  
   "duration\_min":120  
}'   
Response   
{  
  "id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "variant\_id": null,  
  "starts\_at": "2027-08-15T13:00:00+00:00",  
  "starts\_at\_local": "2027-08-15T09:00:00-04:00",  
  "ends\_at": "2027-08-15T17:00:00+00:00",  
  "ends\_at\_local": "2027-08-15T13:00:00-04:00",  
  "timezone": "America/New\_York",  
  "charter\_mode": "exclusive",  
  "status": "open",  
  "capacity\_total": 12,  
  "capacity\_confirmed": 0,  
  "capacity\_held": 0,  
  "capacity\_remaining": 12,  
  "price\_override": null,  
  "schedule\_template\_id": null,  
  "bookable": false,  
  "reason\_code": null,  
  "reason\_detail": null  
}   
**GET**  
[/v2/admin/availabilities/{availability\_id}/explain](http://127.0.0.1:8000/docs#/admin-availability/explain_availability_v2_admin_availabilities__availability_id__explain_get)  
Explain Availability

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/admin/availabilities/46c48283-df62-4d27-bd58-015e79ecf15a/explain?party\_size=2' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{

  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",

  "party\_size": 2,

  "bookable": true,

  "reason\_code": null,

  "all\_failures": \[\],

  "capacity\_remaining": 12,

  "evaluated\_at": "2026-10-15T13:34:14.396974+00:00",

  "crew": {

    "feasible": true,

    "unconstrained": true,

    "required": \[\],

    "available": \[\],

    "shortfalls": \[\],

    "contested": false,

    "candidates\_considered": 0,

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

    "has\_blocking\_maintenance": false,

    "has\_blackout": false,

    "has\_conflicting\_vessel\_reservation": false,

    "crew\_is\_feasible": true,

    "resources\_are\_available": true,

    "timezone": "America/New\_York",

    "cutoff\_minutes": 1440,

    "booking\_window\_days": 365

  }

} 

### **`ATCH /v2/admin/availabilities/{availability_id}`**

Feature: Update an Existing Yacht Departure

### **1\. What does this endpoint do?**

Suppose Kokomo has scheduled Wanderlust's Half-Day Charter for August 15, 2027, from 9 AM to 1 PM.

Later, the operator decides that this departure should no longer be available for booking.

Instead of deleting the record, we can test changing its status.

PATCH /v2/admin/availabilities/{availability\_id} 

## **`GET /v2/offerings/{offering_id}/availabilities`**

Module: Public Availability

Now we'll test whether customers can see Wanderlust's available charter departures on the booking website.

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/offerings/23dcb94d-c041-4c18-beb4-08fc30c2875f/availabilities?from=2027-08-01\&to=2027-08-31\&party\_size=2\&include\_unbookable=true' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{

  "timezone": "America/New\_York",

  "party\_size": 2,

  "availabilities": \[

    {

      "id": "46c48283-df62-4d27-bd58-015e79ecf15a",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-08-15T13:00:00+00:00",

      "starts\_at\_local": "2027-08-15T09:00:00-04:00",

      "ends\_at": "2027-08-15T17:00:00+00:00",

      "ends\_at\_local": "2027-08-15T13:00:00-04:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "open",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": null,

      "bookable": true,

      "reason\_code": null,

      "reason\_detail": null

    }

  \]

} 

API: `GET /v2/availabilities/{availability_id}`

### **1\. What does this API do?**

This endpoint retrieves the details of a specific departure.

Example: A customer selects Wanderlust's August 15 departure. The booking website can retrieve its current availability details before continuing toward checkout.

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/availabilities/46c48283-df62-4d27-bd58-015e79ecf15a?party\_size=2' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id:  be-co-kokomo' 

{

  "id": "46c48283-df62-4d27-bd58-015e79ecf15a",

  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

  "variant\_id": null,

  "starts\_at": "2027-08-15T13:00:00+00:00",

  "starts\_at\_local": "2027-08-15T09:00:00-04:00",

  "ends\_at": "2027-08-15T17:00:00+00:00",

  "ends\_at\_local": "2027-08-15T13:00:00-04:00",

  "timezone": "America/New\_York",

  "charter\_mode": "exclusive",

  "status": "open",

  "capacity\_total": 12,

  "capacity\_confirmed": 0,

  "capacity\_held": 0,

  "capacity\_remaining": 12,

  "price\_override": null,

  "schedule\_template\_id": null,

  "bookable": true,

  "reason\_code": null,

  "reason\_detail": null

} 

## **Endpoint  — `GET /v2/calendar`**

Module: Public Calendar

Now we'll test the monthly booking calendar for Wanderlust.

### **1\. What does this API do?**

This endpoint retrieves charter availability in a calendar format so customers can select a date on the booking website.

curl \-X 'GET' \\

  'http\://127.0.0.1:8000/v2/calendar?yacht\_id=1c82ebfa-93fc-4c10-a456-5033f7e4c4b7\&limit=100\&offset=0' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{

  "timezone": "America/New\_York",

  "pagination": {

    "limit": 100,

    "offset": 0,

    "total": 57,

    "has\_more": false

  },

  "slots": \[

    {

      "id": "5dcb7df9-6da3-4ebd-90f6-84577145eb75",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-01T14:00:00+00:00",

      "starts\_at\_local": "2027-01-01T09:00:00-05:00",

      "ends\_at": "2027-01-01T18:00:00+00:00",

      "ends\_at\_local": "2027-01-01T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-01",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "35a6e0a5-351e-4402-9759-afc26ed47829",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-02T14:00:00+00:00",

      "starts\_at\_local": "2027-01-02T09:00:00-05:00",

      "ends\_at": "2027-01-02T18:00:00+00:00",

      "ends\_at\_local": "2027-01-02T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-02",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "ae028c62-1abe-4e9c-8c38-5500ed08dce3",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-03T14:00:00+00:00",

      "starts\_at\_local": "2027-01-03T09:00:00-05:00",

      "ends\_at": "2027-01-03T18:00:00+00:00",

      "ends\_at\_local": "2027-01-03T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-03",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "89b8a7a8-edca-427c-b13c-85dac59f2218",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-04T14:00:00+00:00",

      "starts\_at\_local": "2027-01-04T09:00:00-05:00",

      "ends\_at": "2027-01-04T18:00:00+00:00",

      "ends\_at\_local": "2027-01-04T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-04",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "303cad85-6760-4774-aec0-715e8b508188",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-05T14:00:00+00:00",

      "starts\_at\_local": "2027-01-05T09:00:00-05:00",

      "ends\_at": "2027-01-05T18:00:00+00:00",

      "ends\_at\_local": "2027-01-05T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-05",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "2c4bb0fb-7b4d-4f0e-a295-976d44aa1a3e",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-06T14:00:00+00:00",

      "starts\_at\_local": "2027-01-06T09:00:00-05:00",

      "ends\_at": "2027-01-06T18:00:00+00:00",

      "ends\_at\_local": "2027-01-06T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-06",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "7e5d3475-c6e8-4b67-8cbe-1ca6c53c4219",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-07T14:00:00+00:00",

      "starts\_at\_local": "2027-01-07T09:00:00-05:00",

      "ends\_at": "2027-01-07T18:00:00+00:00",

      "ends\_at\_local": "2027-01-07T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-07",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "1744e24b-1e9d-4635-8a3d-636e436f1ece",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-08T14:00:00+00:00",

      "starts\_at\_local": "2027-01-08T09:00:00-05:00",

      "ends\_at": "2027-01-08T18:00:00+00:00",

      "ends\_at\_local": "2027-01-08T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-08",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "6b9fafe5-894e-4a27-a867-ac241a2016df",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-09T14:00:00+00:00",

      "starts\_at\_local": "2027-01-09T09:00:00-05:00",

      "ends\_at": "2027-01-09T18:00:00+00:00",

      "ends\_at\_local": "2027-01-09T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-09",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "faaf0f80-bcbe-4df8-b938-abf902ae1854",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-10T14:00:00+00:00",

      "starts\_at\_local": "2027-01-10T09:00:00-05:00",

      "ends\_at": "2027-01-10T18:00:00+00:00",

      "ends\_at\_local": "2027-01-10T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-10",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "8fcb4e03-bf28-4c28-a064-ed5b6c2cc08c",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-11T14:00:00+00:00",

      "starts\_at\_local": "2027-01-11T09:00:00-05:00",

      "ends\_at": "2027-01-11T18:00:00+00:00",

      "ends\_at\_local": "2027-01-11T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-11",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "6159140b-993e-4fe9-a955-e0e9ebb728a7",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-12T14:00:00+00:00",

      "starts\_at\_local": "2027-01-12T09:00:00-05:00",

      "ends\_at": "2027-01-12T18:00:00+00:00",

      "ends\_at\_local": "2027-01-12T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-12",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "01612e57-4587-4e9b-948f-5636144ee73b",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-13T14:00:00+00:00",

      "starts\_at\_local": "2027-01-13T09:00:00-05:00",

      "ends\_at": "2027-01-13T18:00:00+00:00",

      "ends\_at\_local": "2027-01-13T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-13",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "8fba3a2a-ffb0-4ff8-858c-c3e37df552e3",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-14T14:00:00+00:00",

      "starts\_at\_local": "2027-01-14T09:00:00-05:00",

      "ends\_at": "2027-01-14T18:00:00+00:00",

      "ends\_at\_local": "2027-01-14T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-14",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "c4731379-cf5e-4fde-852b-a2ec92d53809",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-15T14:00:00+00:00",

      "starts\_at\_local": "2027-01-15T09:00:00-05:00",

      "ends\_at": "2027-01-15T18:00:00+00:00",

      "ends\_at\_local": "2027-01-15T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "blacked\_out",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-15",

      "blocked\_by": \[

        {

          "type": "blackout",

          "id": "ebb9f2e1-b31a-42ed-a197-67a6fe259b92"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "e835d47f-edb3-426f-a157-c7dd4dc39b70",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-16T14:00:00+00:00",

      "starts\_at\_local": "2027-01-16T09:00:00-05:00",

      "ends\_at": "2027-01-16T18:00:00+00:00",

      "ends\_at\_local": "2027-01-16T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "blacked\_out",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-16",

      "blocked\_by": \[

        {

          "type": "blackout",

          "id": "ebb9f2e1-b31a-42ed-a197-67a6fe259b92"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "024e00a8-6ffb-48c6-8a77-1a8e8a5662d0",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-17T14:00:00+00:00",

      "starts\_at\_local": "2027-01-17T09:00:00-05:00",

      "ends\_at": "2027-01-17T18:00:00+00:00",

      "ends\_at\_local": "2027-01-17T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "blacked\_out",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-17",

      "blocked\_by": \[

        {

          "type": "blackout",

          "id": "ebb9f2e1-b31a-42ed-a197-67a6fe259b92"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "3f720846-762e-47c9-8fc6-1ae0d2f4159b",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-18T14:00:00+00:00",

      "starts\_at\_local": "2027-01-18T09:00:00-05:00",

      "ends\_at": "2027-01-18T18:00:00+00:00",

      "ends\_at\_local": "2027-01-18T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-18",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "38b23459-aa47-430a-8180-bc6bad71630f",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-19T14:00:00+00:00",

      "starts\_at\_local": "2027-01-19T09:00:00-05:00",

      "ends\_at": "2027-01-19T18:00:00+00:00",

      "ends\_at\_local": "2027-01-19T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-19",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "55043302-b5f5-4623-8b6c-f97fb36a5adf",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-20T14:00:00+00:00",

      "starts\_at\_local": "2027-01-20T09:00:00-05:00",

      "ends\_at": "2027-01-20T18:00:00+00:00",

      "ends\_at\_local": "2027-01-20T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "maintenance",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-20",

      "blocked\_by": \[

        {

          "type": "maintenance",

          "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "66cf105b-3cac-4777-88d8-7a848096a05e",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-21T14:00:00+00:00",

      "starts\_at\_local": "2027-01-21T09:00:00-05:00",

      "ends\_at": "2027-01-21T18:00:00+00:00",

      "ends\_at\_local": "2027-01-21T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "maintenance",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-21",

      "blocked\_by": \[

        {

          "type": "maintenance",

          "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "c93cc614-26d4-41dd-b6da-2571f10ab387",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-22T14:00:00+00:00",

      "starts\_at\_local": "2027-01-22T09:00:00-05:00",

      "ends\_at": "2027-01-22T18:00:00+00:00",

      "ends\_at\_local": "2027-01-22T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "maintenance",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-22",

      "blocked\_by": \[

        {

          "type": "maintenance",

          "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "fe5d8b13-77fe-4bf1-885a-c610d87a251f",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-23T14:00:00+00:00",

      "starts\_at\_local": "2027-01-23T09:00:00-05:00",

      "ends\_at": "2027-01-23T18:00:00+00:00",

      "ends\_at\_local": "2027-01-23T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-23",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "dcafa094-4c2f-4c60-a701-13890b33e238",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-24T14:00:00+00:00",

      "starts\_at\_local": "2027-01-24T09:00:00-05:00",

      "ends\_at": "2027-01-24T18:00:00+00:00",

      "ends\_at\_local": "2027-01-24T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-24",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "139a38fc-4416-406a-b7c5-263e6c51d3fb",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-25T14:00:00+00:00",

      "starts\_at\_local": "2027-01-25T09:00:00-05:00",

      "ends\_at": "2027-01-25T18:00:00+00:00",

      "ends\_at\_local": "2027-01-25T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-25",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "577fd5f4-7253-460a-88c2-b7c7a409a206",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-26T14:00:00+00:00",

      "starts\_at\_local": "2027-01-26T09:00:00-05:00",

      "ends\_at": "2027-01-26T18:00:00+00:00",

      "ends\_at\_local": "2027-01-26T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-26",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "ae3ec17e-68d2-4b68-b8ff-c3b029c7421a",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-27T14:00:00+00:00",

      "starts\_at\_local": "2027-01-27T09:00:00-05:00",

      "ends\_at": "2027-01-27T18:00:00+00:00",

      "ends\_at\_local": "2027-01-27T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-27",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "2aba18b0-4d29-4cd3-ab61-6cf2b82e8576",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-28T14:00:00+00:00",

      "starts\_at\_local": "2027-01-28T09:00:00-05:00",

      "ends\_at": "2027-01-28T18:00:00+00:00",

      "ends\_at\_local": "2027-01-28T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-28",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "7c0636c2-7304-4aea-ad2b-2440e5720004",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-29T14:00:00+00:00",

      "starts\_at\_local": "2027-01-29T09:00:00-05:00",

      "ends\_at": "2027-01-29T18:00:00+00:00",

      "ends\_at\_local": "2027-01-29T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-29",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "c1e7096f-5240-4624-973d-417bfe449184",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-30T14:00:00+00:00",

      "starts\_at\_local": "2027-01-30T09:00:00-05:00",

      "ends\_at": "2027-01-30T18:00:00+00:00",

      "ends\_at\_local": "2027-01-30T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-30",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "73f6524b-8cc7-4982-81f2-144a2d7c82ae",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-01-31T14:00:00+00:00",

      "starts\_at\_local": "2027-01-31T09:00:00-05:00",

      "ends\_at": "2027-01-31T18:00:00+00:00",

      "ends\_at\_local": "2027-01-31T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-01-31",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "36a96e9c-7bdc-4f5c-9400-decfdf948dd6",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-01T14:00:00+00:00",

      "starts\_at\_local": "2027-02-01T09:00:00-05:00",

      "ends\_at": "2027-02-01T18:00:00+00:00",

      "ends\_at\_local": "2027-02-01T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-01",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "a519b043-50c2-46e3-9475-6f0157d4f16c",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-02T14:00:00+00:00",

      "starts\_at\_local": "2027-02-02T09:00:00-05:00",

      "ends\_at": "2027-02-02T18:00:00+00:00",

      "ends\_at\_local": "2027-02-02T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-02",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "e229b2f1-f5f1-4ae3-9751-857f0511b7c0",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-03T14:00:00+00:00",

      "starts\_at\_local": "2027-02-03T09:00:00-05:00",

      "ends\_at": "2027-02-03T18:00:00+00:00",

      "ends\_at\_local": "2027-02-03T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-03",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "a94eeac6-e03c-4762-9dd7-b94cd659d8fd",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-04T14:00:00+00:00",

      "starts\_at\_local": "2027-02-04T09:00:00-05:00",

      "ends\_at": "2027-02-04T18:00:00+00:00",

      "ends\_at\_local": "2027-02-04T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-04",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "569d49e2-cd0d-4204-8761-2ebc7152de8c",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-05T14:00:00+00:00",

      "starts\_at\_local": "2027-02-05T09:00:00-05:00",

      "ends\_at": "2027-02-05T18:00:00+00:00",

      "ends\_at\_local": "2027-02-05T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-05",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "fb782905-b77a-4550-83b6-843269b1c6bd",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-06T14:00:00+00:00",

      "starts\_at\_local": "2027-02-06T09:00:00-05:00",

      "ends\_at": "2027-02-06T18:00:00+00:00",

      "ends\_at\_local": "2027-02-06T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-06",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "a1570fed-602f-40d8-ad0b-a9f0679dfb5c",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-07T14:00:00+00:00",

      "starts\_at\_local": "2027-02-07T09:00:00-05:00",

      "ends\_at": "2027-02-07T18:00:00+00:00",

      "ends\_at\_local": "2027-02-07T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-07",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "973ab522-82b0-41d1-b68d-47f0b8bab76e",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-08T14:00:00+00:00",

      "starts\_at\_local": "2027-02-08T09:00:00-05:00",

      "ends\_at": "2027-02-08T18:00:00+00:00",

      "ends\_at\_local": "2027-02-08T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-08",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "e38dd668-0d3a-45c1-8aa4-a0b53bc4c398",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-09T14:00:00+00:00",

      "starts\_at\_local": "2027-02-09T09:00:00-05:00",

      "ends\_at": "2027-02-09T18:00:00+00:00",

      "ends\_at\_local": "2027-02-09T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-09",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "8389400f-aefb-4e3b-b205-2032e6ad0114",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-10T14:00:00+00:00",

      "starts\_at\_local": "2027-02-10T09:00:00-05:00",

      "ends\_at": "2027-02-10T18:00:00+00:00",

      "ends\_at\_local": "2027-02-10T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-10",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "93c169fb-2d81-465f-8c65-6e29dcb4071f",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-11T14:00:00+00:00",

      "starts\_at\_local": "2027-02-11T09:00:00-05:00",

      "ends\_at": "2027-02-11T18:00:00+00:00",

      "ends\_at\_local": "2027-02-11T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-11",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "add3f29c-9502-4aaf-abfb-b4ecfc02741b",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-12T14:00:00+00:00",

      "starts\_at\_local": "2027-02-12T09:00:00-05:00",

      "ends\_at": "2027-02-12T18:00:00+00:00",

      "ends\_at\_local": "2027-02-12T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-12",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "4c547bb2-f0dc-4f31-a0d4-91e52acedc68",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-13T14:00:00+00:00",

      "starts\_at\_local": "2027-02-13T09:00:00-05:00",

      "ends\_at": "2027-02-13T18:00:00+00:00",

      "ends\_at\_local": "2027-02-13T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-13",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "a192cc53-e12f-4451-b6cc-177e3e761ab2",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-14T14:00:00+00:00",

      "starts\_at\_local": "2027-02-14T09:00:00-05:00",

      "ends\_at": "2027-02-14T18:00:00+00:00",

      "ends\_at\_local": "2027-02-14T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-14",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "6d2f5204-c93b-43e7-829e-154de41c497a",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-15T14:00:00+00:00",

      "starts\_at\_local": "2027-02-15T09:00:00-05:00",

      "ends\_at": "2027-02-15T18:00:00+00:00",

      "ends\_at\_local": "2027-02-15T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-15",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "584c5f0a-b0cb-416a-bb60-ba75e1977a4e",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-16T14:00:00+00:00",

      "starts\_at\_local": "2027-02-16T09:00:00-05:00",

      "ends\_at": "2027-02-16T18:00:00+00:00",

      "ends\_at\_local": "2027-02-16T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-16",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "417616a8-1bb9-462a-93d1-2484db7d9b10",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-17T14:00:00+00:00",

      "starts\_at\_local": "2027-02-17T09:00:00-05:00",

      "ends\_at": "2027-02-17T18:00:00+00:00",

      "ends\_at\_local": "2027-02-17T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-17",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "088f3362-646d-4699-8350-8bfed1211c3d",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-18T14:00:00+00:00",

      "starts\_at\_local": "2027-02-18T09:00:00-05:00",

      "ends\_at": "2027-02-18T18:00:00+00:00",

      "ends\_at\_local": "2027-02-18T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-18",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "aeff757a-488a-4d14-8782-4f667cc2493b",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-19T14:00:00+00:00",

      "starts\_at\_local": "2027-02-19T09:00:00-05:00",

      "ends\_at": "2027-02-19T18:00:00+00:00",

      "ends\_at\_local": "2027-02-19T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-19",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "be59633a-3f06-43cf-8c2c-e6a4905df108",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-20T14:00:00+00:00",

      "starts\_at\_local": "2027-02-20T09:00:00-05:00",

      "ends\_at": "2027-02-20T18:00:00+00:00",

      "ends\_at\_local": "2027-02-20T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-20",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "a7f70679-d7f4-435f-962f-6cdfc61e979a",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-02-21T14:00:00+00:00",

      "starts\_at\_local": "2027-02-21T09:00:00-05:00",

      "ends\_at": "2027-02-21T18:00:00+00:00",

      "ends\_at\_local": "2027-02-21T13:00:00-05:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-02-21",

      "blocked\_by": \[\],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "46c48283-df62-4d27-bd58-015e79ecf15a",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-08-15T13:00:00+00:00",

      "starts\_at\_local": "2027-08-15T09:00:00-04:00",

      "ends\_at": "2027-08-15T17:00:00+00:00",

      "ends\_at\_local": "2027-08-15T13:00:00-04:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "booked",

      "capacity\_total": 12,

      "capacity\_confirmed": 12,

      "capacity\_held": 0,

      "capacity\_remaining": 0,

      "price\_override": null,

      "schedule\_template\_id": null,

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "full",

      "local\_date": "2027-08-15",

      "blocked\_by": \[\],

      "bookings": \[

        {

          "booking\_id": "1231cf16-08d1-4422-8927-ec73f805db51",

          "reference": "BK-1004",

          "status": "confirmed",

          "party\_size": 2,

          "customer\_name": "test"

        }

      \],

      "departed": false

    },

    {

      "id": "cd9b6922-1201-4aba-9bd0-df52c45c7b2e",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-08-16T13:00:00+00:00",

      "starts\_at\_local": "2027-08-16T09:00:00-04:00",

      "ends\_at": "2027-08-16T17:00:00+00:00",

      "ends\_at\_local": "2027-08-16T13:00:00-04:00",

      "timezone": "America/New\_York",

      "charter\_mode": "exclusive",

      "status": "booked",

      "capacity\_total": 12,

      "capacity\_confirmed": 12,

      "capacity\_held": 0,

      "capacity\_remaining": 0,

      "price\_override": null,

      "schedule\_template\_id": null,

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "full",

      "local\_date": "2027-08-16",

      "blocked\_by": \[\],

      "bookings": \[

        {

          "booking\_id": "139d27d6-b9fb-4f12-b031-273522568552",

          "reference": "BK-1005",

          "status": "confirmed",

          "party\_size": 2,

          "customer\_name": "test"

        }

      \],

      "departed": false

    },

    {

      "id": "6c3122a1-373a-4e67-a152-9da094173123",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-08-17T13:00:00+00:00",

      "starts\_at\_local": "2027-08-17T09:00:00-04:00",

      "ends\_at": "2027-08-17T17:00:00+00:00",

      "ends\_at\_local": "2027-08-17T13:00:00-04:00",

      "timezone": "America/New\_York",

      "charter\_mode": "shared",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 2,

      "capacity\_held": 4,

      "capacity\_remaining": 6,

      "price\_override": null,

      "schedule\_template\_id": null,

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-08-17",

      "blocked\_by": \[\],

      "bookings": \[

        {

          "booking\_id": "cf162300-741c-4180-9067-687a3b56e048",

          "reference": "BK-1006",

          "status": "confirmed",

          "party\_size": 2,

          "customer\_name": "test"

        },

        {

          "booking\_id": "b6c24599-a5f2-49a3-b42b-0068948064f3",

          "reference": "BK-1007",

          "status": "hold",

          "party\_size": 4,

          "customer\_name": "test Michael Anderson"

        }

      \],

      "departed": false

    },

    {

      "id": "592f91ca-d2a5-4375-8cef-1913f6bea4d1",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-08-20T13:00:00+00:00",

      "starts\_at\_local": "2027-08-20T09:00:00-04:00",

      "ends\_at": "2027-08-20T17:00:00+00:00",

      "ends\_at\_local": "2027-08-20T13:00:00-04:00",

      "timezone": "America/New\_York",

      "charter\_mode": "shared",

      "status": "blacked\_out",

      "capacity\_total": 12,

      "capacity\_confirmed": 0,

      "capacity\_held": 0,

      "capacity\_remaining": 12,

      "price\_override": null,

      "schedule\_template\_id": null,

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-08-20",

      "blocked\_by": \[

        {

          "type": "blackout",

          "id": "32006b2c-c629-416e-b385-68af6a979ace"

        }

      \],

      "bookings": \[\],

      "departed": false

    },

    {

      "id": "22737b63-f6ed-430f-9a3d-eff882b8f7da",

      "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",

      "variant\_id": null,

      "starts\_at": "2027-08-23T13:00:00+00:00",

      "starts\_at\_local": "2027-08-23T09:00:00-04:00",

      "ends\_at": "2027-08-23T17:00:00+00:00",

      "ends\_at\_local": "2027-08-23T13:00:00-04:00",

      "timezone": "America/New\_York",

      "charter\_mode": "shared",

      "status": "available",

      "capacity\_total": 12,

      "capacity\_confirmed": 2,

      "capacity\_held": 0,

      "capacity\_remaining": 10,

      "price\_override": null,

      "schedule\_template\_id": null,

      "bookable": false,

      "reason\_code": null,

      "reason\_detail": null,

      "slot\_status": "open",

      "local\_date": "2027-08-23",

      "blocked\_by": \[\],

      "bookings": \[

        {

          "booking\_id": "96747a85-a4fd-486a-a780-abf8ddbc9093",

          "reference": "BK-1008",

          "status": "confirmed",

          "party\_size": 2,

          "customer\_name": "Daniel Carter Test"

        }

      \],

      "departed": false

    }

  \],

  "blackouts": \[

    {

      "id": "ebb9f2e1-b31a-42ed-a197-67a6fe259b92",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "starts\_at": "2027-01-15T05:00:00+00:00",

      "ends\_at": "2027-01-18T05:00:00+00:00",

      "reason": "Yacht unavailable for private use \- API testing",

      "status": "blacked\_out"

    },

    {

      "id": "32006b2c-c629-416e-b385-68af6a979ace",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "starts\_at": "2027-08-20T13:00:00+00:00",

      "ends\_at": "2027-08-20T22:00:00+00:00",

      "reason": "Scheduled yacht maintenance",

      "status": "blacked\_out"

    }

  \],

  "maintenance\_windows": \[

    {

      "id": "38fda877-0e65-461f-938b-eb2d6ffd4ab3",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "starts\_at": "2027-01-20T05:00:00+00:00",

      "ends\_at": "2027-01-23T05:00:00+00:00",

      "kind": "scheduled",

      "reason": "Scheduled engine maintenance \- API testing",

      "status": "maintenance",

      "blocks\_bookings": true,

      "maintenance\_status": "planned"

    },

    {

      "id": "7a541906-f48c-4bcb-9a58-aac0d21795ec",

      "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",

      "starts\_at": "2027-11-01T12:00:00+00:00",

      "ends\_at": "2027-11-03T21:00:00+00:00",

      "kind": "haul\_out",

      "reason": null,

      "status": "maintenance",

      "blocks\_bookings": true,

      "maintenance\_status": "planned"

    }

  \],

  "days": \[

    {

      "local\_date": "2027-01-01",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-02",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-03",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-04",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-05",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-06",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-07",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-08",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-09",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-10",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-11",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-12",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-13",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-14",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-15",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": true,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-16",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": true,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-17",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": true,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-18",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-19",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-20",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": true

    },

    {

      "local\_date": "2027-01-21",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": true

    },

    {

      "local\_date": "2027-01-22",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": true

    },

    {

      "local\_date": "2027-01-23",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-24",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-25",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-26",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-27",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-28",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-29",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-30",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-01-31",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-01",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-02",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-03",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-04",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-05",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-06",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-07",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-08",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-09",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-10",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-11",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-12",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-13",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-14",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-15",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-16",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-17",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-18",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-19",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-20",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-02-21",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-08-15",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 0,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-08-16",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 0,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-08-17",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 6,

      "has\_blackout": false,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-08-20",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 12,

      "has\_blackout": true,

      "has\_maintenance": false

    },

    {

      "local\_date": "2027-08-23",

      "slot\_count": 1,

      "bookable\_count": 0,

      "capacity\_total": 12,

      "capacity\_remaining": 10,

      "has\_blackout": false,

      "has\_maintenance": false

    }

  \]

} 

## **pricing Preview**

We've completed the Availability Management tests. Now we'll check whether Aquasync calculates the correct price for Wanderlust's Half-Day Charter.

Feature: Calculate the Total Charter Price Before Booking

Pricing Preview

Verify charter price, season, fees, taxes and discounts

**POST**  
[/v2/admin/pricing/preview](http://127.0.0.1:8000/docs#/admin-pricing/preview_price_v2_admin_pricing_preview_post)  
Preview Price

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/pricing/preview' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "availability\_id": "46c48283-df62-4d27-bd58-015e79ecf15a",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "trip\_date": "2027-08-15",  
  "party\_size": 2,  
  "booking\_date": "2027-01-15",  
  "duration\_minutes": 240,  
  "discount\_code": "WANDER10"  
}  
'   
Response {  
  "currency": "usd",  
  "lines": \[  
    {  
      "kind": "base",  
      "label": "Wanderlust Half-Day Charter Rates 2027",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 250000,  
      "amount\_cents": 250000,  
      "taxable": true,  
      "sort\_order": 0  
    },  
    {  
      "kind": "fee",  
      "label": "service fee",  
      "basis": "per\_charter",  
      "quantity": 1,  
      "unit\_amount\_cents": 1500,  
      "amount\_cents": 1500,  
      "taxable": true,  
      "sort\_order": 200  
    },  
    {  
      "kind": "tax",  
      "label": "Test Charter Tax (6.000%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": 13581,  
      "taxable": true,  
      "sort\_order": 400  
    },  
    {  
      "kind": "tax",  
      "label": "Sales Tax (8.875%)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": 20089,  
      "taxable": true,  
      "sort\_order": 401  
    },  
    {  
      "kind": "discount",  
      "label": "Wanderlust 10 Percent Promotion (WANDER10)",  
      "basis": "flat",  
      "quantity": 1,  
      "unit\_amount\_cents": null,  
      "amount\_cents": \-25150,  
      "taxable": true,  
      "sort\_order": 500  
    }  
  \],  
  "totals": {  
    "subtotal\_cents": 251500,  
    "addon\_cents": 0,  
    "fee\_cents": 1500,  
    "gratuity\_cents": 0,  
    "tax\_cents": 33670,  
    "discount\_cents": 25150,  
    "credit\_cents": 0,  
    "total\_cents": 260020  
  },  
  "deposit": {  
    "due\_now\_cents": 130010,  
    "balance\_cents": 130010,  
    "balance\_due\_at": "2027-08-08",  
    "deposit\_type": "percent",  
    "is\_refundable": true,  
    "policy\_id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
    "resolved\_from": "tour\_type",  
    "detail": "50.000% of the total is due at booking. The balance is due 7 days before departure."  
  },  
  "policy": {  
    "cancellation": "Cancellation refunds are determined by the time remaining before departure and the applicable refund tier.",  
    "weather": "Operator cancellation for weather is fully refundable.",  
    "deposit": "50.000% of the total is due at booking. The balance is due 7 days before departure."  
  },  
  "explain": {  
    "source": "rate\_card\_entry",  
    "detail": "Matched on season.",  
    "rate\_card\_id": "ea9ada2e-257f-451f-945c-6c31e9262bca",  
    "rate\_card\_name": "Wanderlust Half-Day Charter Rates 2027",  
    "entry\_id": "e9e22cc5-e68d-43d3-a795-feca090329cc",  
    "season\_id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
    "specificity": 8,  
    "deposit\_policy\_from": "tour\_type",  
    "cancellation\_policy\_from": "tour\_type"  
  }  
} 

`POST /v2/admin/schedule-templates`

This endpoint allows an administrator to create a recurring schedule for a yacht, instead of manually creating availability for every single day.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/schedule-templates' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "name": "Wanderlust Daily Half-Day Schedule",  
  "timezone": "America/New\_York",  
  "starts\_on": "2027-01-01",  
  "end\_date": "2027-12-31",  
  "days\_of\_week": \[0, 1, 2, 3, 4, 5, 6\],  
  "local\_start\_time": "09:00",  
  "duration\_minutes": 240,  
  "capacity\_total": 12  
}  
' 

Response   
{  
  "id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",  
  "company\_id": "be-co-kokomo",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "name": "Wanderlust Daily Half-Day Schedule",  
  "frequency": "weekly",  
  "interval": 1,  
  "byweekday": null,  
  "anchor\_mode": "fixed\_local\_time",  
  "local\_start\_time": "09:00",  
  "anchor\_buffer\_minutes": 0,  
  "duration\_minutes": 240,  
  "variant\_id": null,  
  "capacity\_total": 12,  
  "charter\_mode": "exclusive",  
  "price\_override\_cents": null,  
  "horizon\_days": 120,  
  "starts\_on": "2027-01-01",  
  "ends\_on": null,  
  "season\_starts\_on": null,  
  "season\_ends\_on": null,  
  "status": "active",  
  "last\_generated\_through": null  
} 

### **`GET /v2/admin/schedule-templates`**

Feature: View All Recurring Schedules

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/schedule-templates' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
\[  
  {  
    "id": "23eefd74-090b-4fdd-b076-41c3d9db2dad",  
    "company\_id": "be-co-kokomo",  
    "offering\_id": "be-off-half-day-kokomo",  
    "name": "Half-Day Charter Weekly Schedule",  
    "frequency": "weekly",  
    "interval": 1,  
    "byweekday": "1,2,3,4,5",  
    "anchor\_mode": "fixed\_local\_time",  
    "local\_start\_time": "10:00",  
    "anchor\_buffer\_minutes": 0,  
    "duration\_minutes": 240,  
    "variant\_id": null,  
    "capacity\_total": 12,  
    "charter\_mode": "exclusive",  
    "price\_override\_cents": 120000,  
    "horizon\_days": 120,  
    "starts\_on": "2026-08-22",  
    "ends\_on": "2026-12-31",  
    "season\_starts\_on": "2026-08-22",  
    "season\_ends\_on": "2026-12-31",  
    "status": "active",  
    "last\_generated\_through": null  
  },  
  {  
    "id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",  
    "company\_id": "be-co-kokomo",  
    "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
    "name": "Wanderlust Daily Half-Day Schedule",  
    "frequency": "weekly",  
    "interval": 1,  
    "byweekday": null,  
    "anchor\_mode": "fixed\_local\_time",  
    "local\_start\_time": "09:00",  
    "anchor\_buffer\_minutes": 0,  
    "duration\_minutes": 240,  
    "variant\_id": null,  
    "capacity\_total": 12,  
    "charter\_mode": "exclusive",  
    "price\_override\_cents": null,  
    "horizon\_days": 120,  
    "starts\_on": "2027-01-01",  
    "ends\_on": null,  
    "season\_starts\_on": null,  
    "season\_ends\_on": null,  
    "status": "active",  
    "last\_generated\_through": null  
  }  
\] 

### **`GET /v2/admin/schedule-templates/{template_id}`**

Feature: View the details of a recurring yacht schedule.

The endpoint `POST /v2/admin/schedule-templates/{id}/preview` allows you to check which availability slots will be created from a Schedule Template before actually creating them.

In simple terms, it is a test run (dry run).

## **1\. Example using Wanderlust**

You created a Schedule Template with these rules:

* Yacht: Wanderlust  
* Schedule: Every day  
* Departure: 9 AM  
* Duration: 4 hours  
* Capacity: 12 guests  
* Start Date: January 1, 2027

When you execute the Preview endpoint, Aquasync checks the schedule and calculates which availability slots could be generated.

Wanderlust Schedule Template

Daily • 9 AM–1 PM • 12 guests

Jan 1

Friday

9 AM–1 PM

Jan 2

Saturday

9 AM–1 PM

Jan 3

Sunday

9 AM–1 PM

Example of availability dates that would be generated.

## **2\. What does the preview check?**

The endpoint reports how many slots fall into each category:

| Response Field | Meaning |
| ----- | ----- |
| `created` | Slots that would be created |
| `skipped` | Slots that would be skipped |
| `conflicted` | Slots that conflict with existing availability |
| `blocked` | Slots blocked by scheduling restrictions |
| `items` | Detailed information for each date |
| `dry_run: true` | Confirms that nothing is actually created |

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/schedule-templates/dbdcf0d0-7596-4d2e-a6a3-b40aca16083d/preview' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-d '' 

Response 

{  
  "template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",  
  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
  "dry\_run": true,  
  "window\_starts\_on": "2026-10-24",  
  "window\_ends\_on": "2027-02-21",  
  "created": 52,  
  "skipped": 0,  
  "conflicted": 0,  
  "blocked": 0,  
  "items": \[  
    {  
      "local\_date": "2027-01-01",  
      "outcome": "created",  
      "starts\_at": "2027-01-01T14:00:00+00:00",  
      "ends\_at": "2027-01-01T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-02",  
      "outcome": "created",  
      "starts\_at": "2027-01-02T14:00:00+00:00",  
      "ends\_at": "2027-01-02T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-03",  
      "outcome": "created",  
      "starts\_at": "2027-01-03T14:00:00+00:00",  
      "ends\_at": "2027-01-03T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-04",  
      "outcome": "created",  
      "starts\_at": "2027-01-04T14:00:00+00:00",  
      "ends\_at": "2027-01-04T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-05",  
      "outcome": "created",  
      "starts\_at": "2027-01-05T14:00:00+00:00",  
      "ends\_at": "2027-01-05T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-06",  
      "outcome": "created",  
      "starts\_at": "2027-01-06T14:00:00+00:00",  
      "ends\_at": "2027-01-06T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-07",  
      "outcome": "created",  
      "starts\_at": "2027-01-07T14:00:00+00:00",  
      "ends\_at": "2027-01-07T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-08",  
      "outcome": "created",  
      "starts\_at": "2027-01-08T14:00:00+00:00",  
      "ends\_at": "2027-01-08T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-09",  
      "outcome": "created",  
      "starts\_at": "2027-01-09T14:00:00+00:00",  
      "ends\_at": "2027-01-09T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-10",  
      "outcome": "created",  
      "starts\_at": "2027-01-10T14:00:00+00:00",  
      "ends\_at": "2027-01-10T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-11",  
      "outcome": "created",  
      "starts\_at": "2027-01-11T14:00:00+00:00",  
      "ends\_at": "2027-01-11T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-12",  
      "outcome": "created",  
      "starts\_at": "2027-01-12T14:00:00+00:00",  
      "ends\_at": "2027-01-12T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-13",  
      "outcome": "created",  
      "starts\_at": "2027-01-13T14:00:00+00:00",  
      "ends\_at": "2027-01-13T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-14",  
      "outcome": "created",  
      "starts\_at": "2027-01-14T14:00:00+00:00",  
      "ends\_at": "2027-01-14T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-15",  
      "outcome": "created",  
      "starts\_at": "2027-01-15T14:00:00+00:00",  
      "ends\_at": "2027-01-15T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-16",  
      "outcome": "created",  
      "starts\_at": "2027-01-16T14:00:00+00:00",  
      "ends\_at": "2027-01-16T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-17",  
      "outcome": "created",  
      "starts\_at": "2027-01-17T14:00:00+00:00",  
      "ends\_at": "2027-01-17T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-18",  
      "outcome": "created",  
      "starts\_at": "2027-01-18T14:00:00+00:00",  
      "ends\_at": "2027-01-18T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-19",  
      "outcome": "created",  
      "starts\_at": "2027-01-19T14:00:00+00:00",  
      "ends\_at": "2027-01-19T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-20",  
      "outcome": "created",  
      "starts\_at": "2027-01-20T14:00:00+00:00",  
      "ends\_at": "2027-01-20T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-21",  
      "outcome": "created",  
      "starts\_at": "2027-01-21T14:00:00+00:00",  
      "ends\_at": "2027-01-21T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-22",  
      "outcome": "created",  
      "starts\_at": "2027-01-22T14:00:00+00:00",  
      "ends\_at": "2027-01-22T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-23",  
      "outcome": "created",  
      "starts\_at": "2027-01-23T14:00:00+00:00",  
      "ends\_at": "2027-01-23T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-24",  
      "outcome": "created",  
      "starts\_at": "2027-01-24T14:00:00+00:00",  
      "ends\_at": "2027-01-24T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-25",  
      "outcome": "created",  
      "starts\_at": "2027-01-25T14:00:00+00:00",  
      "ends\_at": "2027-01-25T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-26",  
      "outcome": "created",  
      "starts\_at": "2027-01-26T14:00:00+00:00",  
      "ends\_at": "2027-01-26T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-27",  
      "outcome": "created",  
      "starts\_at": "2027-01-27T14:00:00+00:00",  
      "ends\_at": "2027-01-27T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-28",  
      "outcome": "created",  
      "starts\_at": "2027-01-28T14:00:00+00:00",  
      "ends\_at": "2027-01-28T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-29",  
      "outcome": "created",  
      "starts\_at": "2027-01-29T14:00:00+00:00",  
      "ends\_at": "2027-01-29T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-30",  
      "outcome": "created",  
      "starts\_at": "2027-01-30T14:00:00+00:00",  
      "ends\_at": "2027-01-30T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-01-31",  
      "outcome": "created",  
      "starts\_at": "2027-01-31T14:00:00+00:00",  
      "ends\_at": "2027-01-31T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-01",  
      "outcome": "created",  
      "starts\_at": "2027-02-01T14:00:00+00:00",  
      "ends\_at": "2027-02-01T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-02",  
      "outcome": "created",  
      "starts\_at": "2027-02-02T14:00:00+00:00",  
      "ends\_at": "2027-02-02T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-03",  
      "outcome": "created",  
      "starts\_at": "2027-02-03T14:00:00+00:00",  
      "ends\_at": "2027-02-03T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-04",  
      "outcome": "created",  
      "starts\_at": "2027-02-04T14:00:00+00:00",  
      "ends\_at": "2027-02-04T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-05",  
      "outcome": "created",  
      "starts\_at": "2027-02-05T14:00:00+00:00",  
      "ends\_at": "2027-02-05T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-06",  
      "outcome": "created",  
      "starts\_at": "2027-02-06T14:00:00+00:00",  
      "ends\_at": "2027-02-06T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-07",  
      "outcome": "created",  
      "starts\_at": "2027-02-07T14:00:00+00:00",  
      "ends\_at": "2027-02-07T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-08",  
      "outcome": "created",  
      "starts\_at": "2027-02-08T14:00:00+00:00",  
      "ends\_at": "2027-02-08T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-09",  
      "outcome": "created",  
      "starts\_at": "2027-02-09T14:00:00+00:00",  
      "ends\_at": "2027-02-09T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-10",  
      "outcome": "created",  
      "starts\_at": "2027-02-10T14:00:00+00:00",  
      "ends\_at": "2027-02-10T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-11",  
      "outcome": "created",  
      "starts\_at": "2027-02-11T14:00:00+00:00",  
      "ends\_at": "2027-02-11T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-12",  
      "outcome": "created",  
      "starts\_at": "2027-02-12T14:00:00+00:00",  
      "ends\_at": "2027-02-12T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-13",  
      "outcome": "created",  
      "starts\_at": "2027-02-13T14:00:00+00:00",  
      "ends\_at": "2027-02-13T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-14",  
      "outcome": "created",  
      "starts\_at": "2027-02-14T14:00:00+00:00",  
      "ends\_at": "2027-02-14T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-15",  
      "outcome": "created",  
      "starts\_at": "2027-02-15T14:00:00+00:00",  
      "ends\_at": "2027-02-15T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-16",  
      "outcome": "created",  
      "starts\_at": "2027-02-16T14:00:00+00:00",  
      "ends\_at": "2027-02-16T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-17",  
      "outcome": "created",  
      "starts\_at": "2027-02-17T14:00:00+00:00",  
      "ends\_at": "2027-02-17T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-18",  
      "outcome": "created",  
      "starts\_at": "2027-02-18T14:00:00+00:00",  
      "ends\_at": "2027-02-18T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-19",  
      "outcome": "created",  
      "starts\_at": "2027-02-19T14:00:00+00:00",  
      "ends\_at": "2027-02-19T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-20",  
      "outcome": "created",  
      "starts\_at": "2027-02-20T14:00:00+00:00",  
      "ends\_at": "2027-02-20T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    },  
    {  
      "local\_date": "2027-02-21",  
      "outcome": "created",  
      "starts\_at": "2027-02-21T14:00:00+00:00",  
      "ends\_at": "2027-02-21T18:00:00+00:00",  
      "reason": "would be created",  
      "availability\_id": null  
    }  
  \]  
} 

`POST /v2/admin/schedule-templates/{id}/generate`

This endpoint automatically creates actual availability slots using the schedule template you already created.

Example — Wanderlust:

* Your template says the yacht operates daily from 9 AM to 1 PM.  
* Preview shows 52 possible availability slots.  
* Generate creates those 52 slots in the database, assuming no conflicts.

Simple difference:

* Create Template \= Define when the yacht operates.  
* Preview \= Check which dates will be available.  
* Generate \= Save those dates so customers can potentially book them.

You don't need to create availability manually for every day.

curl \-X 'POST' \\

  'http\://127.0.0.1:8000/v2/admin/schedule-templates/dbdcf0d0-7596-4d2e-a6a3-b40aca16083d/generate' \\

  \-H 'accept: \*/\*' \\

  \-H 'X-Company-Id: be-co-kokomo' \\

  \-d '' 

Response 

{

  "template\_id": "dbdcf0d0-7596-4d2e-a6a3-b40aca16083d",

  "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",

  "dry\_run": false,

  "window\_starts\_on": "2026-10-24",

  "window\_ends\_on": "2027-02-21",

  "created": 52,

  "skipped": 0,

  "conflicted": 0,

  "blocked": 0,

  "items": \[

    {

      "local\_date": "2027-01-01",

      "outcome": "created",

      "starts\_at": "2027-01-01T14:00:00+00:00",

      "ends\_at": "2027-01-01T18:00:00+00:00",

      "reason": null,

      "availability\_id": "5dcb7df9-6da3-4ebd-90f6-84577145eb75"

    },

    {

      "local\_date": "2027-01-02",

      "outcome": "created",

      "starts\_at": "2027-01-02T14:00:00+00:00",

      "ends\_at": "2027-01-02T18:00:00+00:00",

      "reason": null,

      "availability\_id": "35a6e0a5-351e-4402-9759-afc26ed47829"

    },

    {

      "local\_date": "2027-01-03",

      "outcome": "created",

      "starts\_at": "2027-01-03T14:00:00+00:00",

      "ends\_at": "2027-01-03T18:00:00+00:00",

      "reason": null,

      "availability\_id": "ae028c62-1abe-4e9c-8c38-5500ed08dce3"

    },

    {

      "local\_date": "2027-01-04",

      "outcome": "created",

      "starts\_at": "2027-01-04T14:00:00+00:00",

      "ends\_at": "2027-01-04T18:00:00+00:00",

      "reason": null,

      "availability\_id": "89b8a7a8-edca-427c-b13c-85dac59f2218"

    },

    {

      "local\_date": "2027-01-05",

      "outcome": "created",

      "starts\_at": "2027-01-05T14:00:00+00:00",

      "ends\_at": "2027-01-05T18:00:00+00:00",

      "reason": null,

      "availability\_id": "303cad85-6760-4774-aec0-715e8b508188"

    },

    {

      "local\_date": "2027-01-06",

      "outcome": "created",

      "starts\_at": "2027-01-06T14:00:00+00:00",

      "ends\_at": "2027-01-06T18:00:00+00:00",

      "reason": null,

      "availability\_id": "2c4bb0fb-7b4d-4f0e-a295-976d44aa1a3e"

    },

    {

      "local\_date": "2027-01-07",

      "outcome": "created",

      "starts\_at": "2027-01-07T14:00:00+00:00",

      "ends\_at": "2027-01-07T18:00:00+00:00",

      "reason": null,

      "availability\_id": "7e5d3475-c6e8-4b67-8cbe-1ca6c53c4219"

    },

    {

      "local\_date": "2027-01-08",

      "outcome": "created",

      "starts\_at": "2027-01-08T14:00:00+00:00",

      "ends\_at": "2027-01-08T18:00:00+00:00",

      "reason": null,

      "availability\_id": "1744e24b-1e9d-4635-8a3d-636e436f1ece"

    },

    {

      "local\_date": "2027-01-09",

      "outcome": "created",

      "starts\_at": "2027-01-09T14:00:00+00:00",

      "ends\_at": "2027-01-09T18:00:00+00:00",

      "reason": null,

      "availability\_id": "6b9fafe5-894e-4a27-a867-ac241a2016df"

    },

    {

      "local\_date": "2027-01-10",

      "outcome": "created",

      "starts\_at": "2027-01-10T14:00:00+00:00",

      "ends\_at": "2027-01-10T18:00:00+00:00",

      "reason": null,

      "availability\_id": "faaf0f80-bcbe-4df8-b938-abf902ae1854"

    },

    {

      "local\_date": "2027-01-11",

      "outcome": "created",

      "starts\_at": "2027-01-11T14:00:00+00:00",

      "ends\_at": "2027-01-11T18:00:00+00:00",

      "reason": null,

      "availability\_id": "8fcb4e03-bf28-4c28-a064-ed5b6c2cc08c"

    },

    {

      "local\_date": "2027-01-12",

      "outcome": "created",

      "starts\_at": "2027-01-12T14:00:00+00:00",

      "ends\_at": "2027-01-12T18:00:00+00:00",

      "reason": null,

      "availability\_id": "6159140b-993e-4fe9-a955-e0e9ebb728a7"

    },

    {

      "local\_date": "2027-01-13",

      "outcome": "created",

      "starts\_at": "2027-01-13T14:00:00+00:00",

      "ends\_at": "2027-01-13T18:00:00+00:00",

      "reason": null,

      "availability\_id": "01612e57-4587-4e9b-948f-5636144ee73b"

    },

    {

      "local\_date": "2027-01-14",

      "outcome": "created",

      "starts\_at": "2027-01-14T14:00:00+00:00",

      "ends\_at": "2027-01-14T18:00:00+00:00",

      "reason": null,

      "availability\_id": "8fba3a2a-ffb0-4ff8-858c-c3e37df552e3"

    },

    {

      "local\_date": "2027-01-15",

      "outcome": "created",

      "starts\_at": "2027-01-15T14:00:00+00:00",

      "ends\_at": "2027-01-15T18:00:00+00:00",

      "reason": null,

      "availability\_id": "c4731379-cf5e-4fde-852b-a2ec92d53809"

    },

    {

      "local\_date": "2027-01-16",

      "outcome": "created",

      "starts\_at": "2027-01-16T14:00:00+00:00",

      "ends\_at": "2027-01-16T18:00:00+00:00",

      "reason": null,

      "availability\_id": "e835d47f-edb3-426f-a157-c7dd4dc39b70"

    },

    {

      "local\_date": "2027-01-17",

      "outcome": "created",

      "starts\_at": "2027-01-17T14:00:00+00:00",

      "ends\_at": "2027-01-17T18:00:00+00:00",

      "reason": null,

      "availability\_id": "024e00a8-6ffb-48c6-8a77-1a8e8a5662d0"

    },

    {

      "local\_date": "2027-01-18",

      "outcome": "created",

      "starts\_at": "2027-01-18T14:00:00+00:00",

      "ends\_at": "2027-01-18T18:00:00+00:00",

      "reason": null,

      "availability\_id": "3f720846-762e-47c9-8fc6-1ae0d2f4159b"

    },

    {

      "local\_date": "2027-01-19",

      "outcome": "created",

      "starts\_at": "2027-01-19T14:00:00+00:00",

      "ends\_at": "2027-01-19T18:00:00+00:00",

      "reason": null,

      "availability\_id": "38b23459-aa47-430a-8180-bc6bad71630f"

    },

    {

      "local\_date": "2027-01-20",

      "outcome": "created",

      "starts\_at": "2027-01-20T14:00:00+00:00",

      "ends\_at": "2027-01-20T18:00:00+00:00",

      "reason": null,

      "availability\_id": "55043302-b5f5-4623-8b6c-f97fb36a5adf"

    },

    {

      "local\_date": "2027-01-21",

      "outcome": "created",

      "starts\_at": "2027-01-21T14:00:00+00:00",

      "ends\_at": "2027-01-21T18:00:00+00:00",

      "reason": null,

      "availability\_id": "66cf105b-3cac-4777-88d8-7a848096a05e"

    },

    {

      "local\_date": "2027-01-22",

      "outcome": "created",

      "starts\_at": "2027-01-22T14:00:00+00:00",

      "ends\_at": "2027-01-22T18:00:00+00:00",

      "reason": null,

      "availability\_id": "c93cc614-26d4-41dd-b6da-2571f10ab387"

    },

    {

      "local\_date": "2027-01-23",

      "outcome": "created",

      "starts\_at": "2027-01-23T14:00:00+00:00",

      "ends\_at": "2027-01-23T18:00:00+00:00",

      "reason": null,

      "availability\_id": "fe5d8b13-77fe-4bf1-885a-c610d87a251f"

    },

    {

      "local\_date": "2027-01-24",

      "outcome": "created",

      "starts\_at": "2027-01-24T14:00:00+00:00",

      "ends\_at": "2027-01-24T18:00:00+00:00",

      "reason": null,

      "availability\_id": "dcafa094-4c2f-4c60-a701-13890b33e238"

    },

    {

      "local\_date": "2027-01-25",

      "outcome": "created",

      "starts\_at": "2027-01-25T14:00:00+00:00",

      "ends\_at": "2027-01-25T18:00:00+00:00",

      "reason": null,

      "availability\_id": "139a38fc-4416-406a-b7c5-263e6c51d3fb"

    },

    {

      "local\_date": "2027-01-26",

      "outcome": "created",

      "starts\_at": "2027-01-26T14:00:00+00:00",

      "ends\_at": "2027-01-26T18:00:00+00:00",

      "reason": null,

      "availability\_id": "577fd5f4-7253-460a-88c2-b7c7a409a206"

    },

    {

      "local\_date": "2027-01-27",

      "outcome": "created",

      "starts\_at": "2027-01-27T14:00:00+00:00",

      "ends\_at": "2027-01-27T18:00:00+00:00",

      "reason": null,

      "availability\_id": "ae3ec17e-68d2-4b68-b8ff-c3b029c7421a"

    },

    {

      "local\_date": "2027-01-28",

      "outcome": "created",

      "starts\_at": "2027-01-28T14:00:00+00:00",

      "ends\_at": "2027-01-28T18:00:00+00:00",

      "reason": null,

      "availability\_id": "2aba18b0-4d29-4cd3-ab61-6cf2b82e8576"

    },

    {

      "local\_date": "2027-01-29",

      "outcome": "created",

      "starts\_at": "2027-01-29T14:00:00+00:00",

      "ends\_at": "2027-01-29T18:00:00+00:00",

      "reason": null,

      "availability\_id": "7c0636c2-7304-4aea-ad2b-2440e5720004"

    },

    {

      "local\_date": "2027-01-30",

      "outcome": "created",

      "starts\_at": "2027-01-30T14:00:00+00:00",

      "ends\_at": "2027-01-30T18:00:00+00:00",

      "reason": null,

      "availability\_id": "c1e7096f-5240-4624-973d-417bfe449184"

    },

    {

      "local\_date": "2027-01-31",

      "outcome": "created",

      "starts\_at": "2027-01-31T14:00:00+00:00",

      "ends\_at": "2027-01-31T18:00:00+00:00",

      "reason": null,

      "availability\_id": "73f6524b-8cc7-4982-81f2-144a2d7c82ae"

    },

    {

      "local\_date": "2027-02-01",

      "outcome": "created",

      "starts\_at": "2027-02-01T14:00:00+00:00",

      "ends\_at": "2027-02-01T18:00:00+00:00",

      "reason": null,

      "availability\_id": "36a96e9c-7bdc-4f5c-9400-decfdf948dd6"

    },

    {

      "local\_date": "2027-02-02",

      "outcome": "created",

      "starts\_at": "2027-02-02T14:00:00+00:00",

      "ends\_at": "2027-02-02T18:00:00+00:00",

      "reason": null,

      "availability\_id": "a519b043-50c2-46e3-9475-6f0157d4f16c"

    },

    {

      "local\_date": "2027-02-03",

      "outcome": "created",

      "starts\_at": "2027-02-03T14:00:00+00:00",

      "ends\_at": "2027-02-03T18:00:00+00:00",

      "reason": null,

      "availability\_id": "e229b2f1-f5f1-4ae3-9751-857f0511b7c0"

    },

    {

      "local\_date": "2027-02-04",

      "outcome": "created",

      "starts\_at": "2027-02-04T14:00:00+00:00",

      "ends\_at": "2027-02-04T18:00:00+00:00",

      "reason": null,

      "availability\_id": "a94eeac6-e03c-4762-9dd7-b94cd659d8fd"

    },

    {

      "local\_date": "2027-02-05",

      "outcome": "created",

      "starts\_at": "2027-02-05T14:00:00+00:00",

      "ends\_at": "2027-02-05T18:00:00+00:00",

      "reason": null,

      "availability\_id": "569d49e2-cd0d-4204-8761-2ebc7152de8c"

    },

    {

      "local\_date": "2027-02-06",

      "outcome": "created",

      "starts\_at": "2027-02-06T14:00:00+00:00",

      "ends\_at": "2027-02-06T18:00:00+00:00",

      "reason": null,

      "availability\_id": "fb782905-b77a-4550-83b6-843269b1c6bd"

    },

    {

      "local\_date": "2027-02-07",

      "outcome": "created",

      "starts\_at": "2027-02-07T14:00:00+00:00",

      "ends\_at": "2027-02-07T18:00:00+00:00",

      "reason": null,

      "availability\_id": "a1570fed-602f-40d8-ad0b-a9f0679dfb5c"

    },

    {

      "local\_date": "2027-02-08",

      "outcome": "created",

      "starts\_at": "2027-02-08T14:00:00+00:00",

      "ends\_at": "2027-02-08T18:00:00+00:00",

      "reason": null,

      "availability\_id": "973ab522-82b0-41d1-b68d-47f0b8bab76e"

    },

    {

      "local\_date": "2027-02-09",

      "outcome": "created",

      "starts\_at": "2027-02-09T14:00:00+00:00",

      "ends\_at": "2027-02-09T18:00:00+00:00",

      "reason": null,

      "availability\_id": "e38dd668-0d3a-45c1-8aa4-a0b53bc4c398"

    },

    {

      "local\_date": "2027-02-10",

      "outcome": "created",

      "starts\_at": "2027-02-10T14:00:00+00:00",

      "ends\_at": "2027-02-10T18:00:00+00:00",

      "reason": null,

      "availability\_id": "8389400f-aefb-4e3b-b205-2032e6ad0114"

    },

    {

      "local\_date": "2027-02-11",

      "outcome": "created",

      "starts\_at": "2027-02-11T14:00:00+00:00",

      "ends\_at": "2027-02-11T18:00:00+00:00",

      "reason": null,

      "availability\_id": "93c169fb-2d81-465f-8c65-6e29dcb4071f"

    },

    {

      "local\_date": "2027-02-12",

      "outcome": "created",

      "starts\_at": "2027-02-12T14:00:00+00:00",

      "ends\_at": "2027-02-12T18:00:00+00:00",

      "reason": null,

      "availability\_id": "add3f29c-9502-4aaf-abfb-b4ecfc02741b"

    },

    {

      "local\_date": "2027-02-13",

      "outcome": "created",

      "starts\_at": "2027-02-13T14:00:00+00:00",

      "ends\_at": "2027-02-13T18:00:00+00:00",

      "reason": null,

      "availability\_id": "4c547bb2-f0dc-4f31-a0d4-91e52acedc68"

    },

    {

      "local\_date": "2027-02-14",

      "outcome": "created",

      "starts\_at": "2027-02-14T14:00:00+00:00",

      "ends\_at": "2027-02-14T18:00:00+00:00",

      "reason": null,

      "availability\_id": "a192cc53-e12f-4451-b6cc-177e3e761ab2"

    },

    {

      "local\_date": "2027-02-15",

      "outcome": "created",

      "starts\_at": "2027-02-15T14:00:00+00:00",

      "ends\_at": "2027-02-15T18:00:00+00:00",

      "reason": null,

      "availability\_id": "6d2f5204-c93b-43e7-829e-154de41c497a"

    },

    {

      "local\_date": "2027-02-16",

      "outcome": "created",

      "starts\_at": "2027-02-16T14:00:00+00:00",

      "ends\_at": "2027-02-16T18:00:00+00:00",

      "reason": null,

      "availability\_id": "584c5f0a-b0cb-416a-bb60-ba75e1977a4e"

    },

    {

      "local\_date": "2027-02-17",

      "outcome": "created",

      "starts\_at": "2027-02-17T14:00:00+00:00",

      "ends\_at": "2027-02-17T18:00:00+00:00",

      "reason": null,

      "availability\_id": "417616a8-1bb9-462a-93d1-2484db7d9b10"

    },

    {

      "local\_date": "2027-02-18",

      "outcome": "created",

      "starts\_at": "2027-02-18T14:00:00+00:00",

      "ends\_at": "2027-02-18T18:00:00+00:00",

      "reason": null,

      "availability\_id": "088f3362-646d-4699-8350-8bfed1211c3d"

    },

    {

      "local\_date": "2027-02-19",

      "outcome": "created",

      "starts\_at": "2027-02-19T14:00:00+00:00",

      "ends\_at": "2027-02-19T18:00:00+00:00",

      "reason": null,

      "availability\_id": "aeff757a-488a-4d14-8782-4f667cc2493b"

    },

    {

      "local\_date": "2027-02-20",

      "outcome": "created",

      "starts\_at": "2027-02-20T14:00:00+00:00",

      "ends\_at": "2027-02-20T18:00:00+00:00",

      "reason": null,

      "availability\_id": "be59633a-3f06-43cf-8c2c-e6a4905df108"

    },

    {

      "local\_date": "2027-02-21",

      "outcome": "created",

      "starts\_at": "2027-02-21T14:00:00+00:00",

      "ends\_at": "2027-02-21T18:00:00+00:00",

      "reason": null,

      "availability\_id": "a7f70679-d7f4-435f-962f-6cdfc61e979a"

    }

  \]

} **5\. PATCH `/v2/admin/schedule-templates/{id}`**

Purpose: Update an existing Schedule Template.

For example, if Wanderlust is no longer operating temporarily, you can pause its schedule.

{

  "status": "paused"

}

This pauses the template so future automatic generation can be stopped. It doesn't necessarily remove availability slots already created.

### **6\. GET `/v2/admin/schedule-templates/{id}/runs`**

Purpose: Check the history of schedule generation.

For example, it tells you:

* When the template was executed.  
* How many availability slots were created.  
* How many were skipped, blocked, or conflicted.  
* Whether the execution was a preview (`dry_run`) or actual generation

Same we have delete endpoint for the 

**DELETE**

[/v2/admin/schedule-templates/{template\_id}](http://127.0.0.1:8000/docs#/admin-availability/delete_schedule_template_v2_admin_schedule_templates__template_id__delete)

Delete Schedule Template

