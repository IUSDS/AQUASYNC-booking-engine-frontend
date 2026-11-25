Deposit policy   
It defines **how much the customer pays when they book** and **when they must pay the remaining balance**. 

 **— `POST /v2/admin/deposit-policies`**  
Phase 6 — Pricing & Policies

Feature: Create a Deposit Policy

### **1\. What does this endpoint do?**

This endpoint creates a policy that determines how much a customer must pay when booking a yacht charter.

For example, Kokomo may allow customers to pay a 50% deposit when reserving Wanderlust and pay the remaining amount later.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/deposit-policies' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "Kokomo 50 Percent Deposit",  
  "deposit\_type": "percent",  
  "percent": 50  
}  
' 

Response  
{  
  "id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
  "company\_id": "be-co-kokomo",  
  "name": "Kokomo 50 Percent Deposit",  
  "code": null,  
  "deposit\_type": "percent",  
  "percent": "50.000",  
  "amount\_cents": null,  
  "is\_refundable": true,  
  "balance\_due\_days\_before": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T13:01:37+00:00",  
  "updated\_at": "2026-10-13T13:01:37+00:00"  
} 

## **`GET /v2/admin/deposit-policies`**

Feature: Retrieve All Deposit Policies

### **1\. What does this endpoint do?**

This endpoint retrieves the deposit policies created for your company.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/deposit-policies' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "deposit\_policies": \[  
    {  
      "id": "a4cdfbfb-9425-4ece-b78c-b9c3d5480228",  
      "company\_id": "be-co-kokomo",  
      "name": "25% Deposit \- 8 Days",  
      "code": "DEPOSIT\_25\_8D",  
      "deposit\_type": "percent",  
      "percent": "25.000",  
      "amount\_cents": null,  
      "is\_refundable": false,  
      "balance\_due\_days\_before": 8,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-09-27T20:41:47+00:00",  
      "updated\_at": "2026-09-27T20:41:47+00:00"  
    },  
    {  
      "id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
      "company\_id": "be-co-kokomo",  
      "name": "Kokomo 50 Percent Deposit",  
      "code": null,  
      "deposit\_type": "percent",  
      "percent": "50.000",  
      "amount\_cents": null,  
      "is\_refundable": true,  
      "balance\_due\_days\_before": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-13T13:01:37+00:00",  
      "updated\_at": "2026-10-13T13:01:37+00:00"  
    }  
  \]  
} 

## **Update Deposit Policy**

`PATCH /v2/admin/deposit-policies/{policy_id}`

We'll test updating the existing 50% deposit policy to make the remaining balance due seven days before departure.

The PATCH body will be:

{  
  "balance\_due\_days\_before": 7  
}  
what this will do

`"balance_due_days_before": 7` means the customer must pay the remaining charter balance 7 days before the scheduled departure date, according to the deposit policy configuration.

### **Example: Kokomo Half-Day Charter**

Suppose a customer books Wanderlust for November 20, 2026\.

| Detail | Amount / Date |
| ----- | ----- |
| Total Charter Price | \$2,000 |
| Deposit Policy | 50% |
| Initial Deposit | \$1,000 |
| Remaining Balance | \$1,000 |
| Charter Date | November 20, 2026 |
| Balance Due Date | November 13, 2026 |

### **How would this work in Aquasync?**

1. At booking: The customer pays a \$1,000 deposit.  
2. After booking: Aquasync records the \$1,000 remaining balance.  
3. Seven days before departure: The remaining \$1,000 becomes due.  
4. Before the charter: The operator can check whether the balance has been paid.

curl \-X 'PATCH' \\  
  'http\://127.0.0.1:8000/v2/admin/deposit-policies/9aac749c-0a88-43bc-9830-979e8186a9d8' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "balance\_due\_days\_before": 7  
}  
' 

Post 

{  
  "id": "9aac749c-0a88-43bc-9830-979e8186a9d8",  
  "company\_id": "be-co-kokomo",  
  "name": "Kokomo 50 Percent Deposit",  
  "code": null,  
  "deposit\_type": "percent",  
  "percent": "50.000",  
  "amount\_cents": null,  
  "is\_refundable": true,  
  "balance\_due\_days\_before": 7,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T13:01:37+00:00",  
  "updated\_at": "2026-10-13T13:07:55+00:00"  
} 

 