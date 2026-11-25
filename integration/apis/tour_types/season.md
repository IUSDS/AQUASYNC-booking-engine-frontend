## **Endpoint 56 — `POST /v2/admin/seasons`**

Feature: Create a Pricing Season

### **1\. What does this endpoint do?**

This endpoint creates a date range that Aquasync can use to apply different yacht charter prices during different periods of the year.

For example, Kokomo Charters might charge higher rates during peak tourist season and lower rates during less busy months.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/seasons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
  "name": "Peak Season 2027",  
  "starts\_on": "2027-07-01",  
  "ends\_on": "2027-12-30"  
}' 

Response   
{  
  "id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
  "company\_id": "be-co-kokomo",  
  "name": "Peak Season 2027",  
  "code": null,  
  "starts\_on": "2027-07-01",  
  "ends\_on": "2027-12-30",  
  "priority": 0,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T12:34:18+00:00",  
  "updated\_at": "2026-10-13T12:34:18+00:00"  
} 

## **Endpoint 57 — `GET /v2/admin/seasons`**

Feature: View All Pricing Seasons

### **1\. What does this endpoint do?**

This endpoint retrieves the pricing seasons created for your company.

For example, if Kokomo has Peak Season, Summer Season, and Off-Peak Season, the administrator can view them all through this endpoint.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/seasons' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "seasons": \[  
    {  
      "id": "c981a188-8870-42c7-9b85-1f9fbb7230dd",  
      "company\_id": "be-co-kokomo",  
      "name": "High Summer",  
      "code": "SUMMER26",  
      "starts\_on": "2026-06-01",  
      "ends\_on": "2026-09-15",  
      "priority": 10,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-06T20:32:11+00:00",  
      "updated\_at": "2026-09-06T20:32:11+00:00"  
    },  
    {  
      "id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
      "company\_id": "be-co-kokomo",  
      "name": "Peak Season 2027",  
      "code": null,  
      "starts\_on": "2027-07-01",  
      "ends\_on": "2027-12-30",  
      "priority": 0,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-13T12:34:18+00:00",  
      "updated\_at": "2026-10-13T12:34:18+00:00"  
    }  
  \]  
} 

## **Endpoint 58 — `GET /v2/admin/seasons/{season_id}`**

Feature: Retrieve an Individual Season

This endpoint retrieves the details of one specific pricing season.

Enter:

`season_id: 9bd97c56-2fc8-4758-8fae-e2e010414924`

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/seasons/9bd97c56-2fc8-4758-8fae-e2e010414924' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "id": "9bd97c56-2fc8-4758-8fae-e2e010414924",  
  "company\_id": "be-co-kokomo",  
  "name": "Peak Season 2027",  
  "code": null,  
  "starts\_on": "2027-07-01",  
  "ends\_on": "2027-12-30",  
  "priority": 0,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T12:34:18+00:00",  
  "updated\_at": "2026-10-13T12:34:18+00:00"  
} 

And patch endpoint to update the season 

