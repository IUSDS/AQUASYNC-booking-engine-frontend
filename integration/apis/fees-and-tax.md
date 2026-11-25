### **`POST /v2/admin/fees`**

Feature: Create an Additional Booking Fee

### **1\. What does this endpoint do?**

This endpoint allows Aquasync administrators to configure additional charges that may apply to a charter booking

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/fees' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "service fee",  
  "fee\_type": "fixed",  
  "amount\_cents": 1500  
}  
'   
Response   
{  
  "id": "8c9e3ad4-f883-48b6-9830-27bf54e01b44",  
  "company\_id": "be-co-kokomo",  
  "name": "service fee",  
  "code": null,  
  "scope\_type": "company",  
  "scope\_id": null,  
  "calculation": "fixed",  
  "amount\_cents": 1500,  
  "percent": null,  
  "basis": "per\_charter",  
  "taxable": true,  
  "sort\_order": 0,  
  "effective\_from": null,  
  "effective\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:47:15+00:00",  
  "updated\_at": "2026-10-13T22:47:15+00:00"  
} 

## **`GET /v2/admin/fees`**

Feature: View All Configured Booking Fees

Assuming you've successfully created the Wanderlust Cleaning Fee using Endpoint 67, we'll now verify that Aquasync has saved it.

### **1\. What does this endpoint do?**

This endpoint retrieves the fees configured for Kokomo Charters.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/fees' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "fees": \[  
    {  
      "id": "8c9e3ad4-f883-48b6-9830-27bf54e01b44",  
      "company\_id": "be-co-kokomo",  
      "name": "service fee",  
      "code": null,  
      "scope\_type": "company",  
      "scope\_id": null,  
      "calculation": "fixed",  
      "amount\_cents": 1500,  
      "percent": null,  
      "basis": "per\_charter",  
      "taxable": true,  
      "sort\_order": 0,  
      "effective\_from": null,  
      "effective\_to": null,  
      "status": "active",  
      "archived\_at": null,  
      "created\_at": "2026-10-13T22:47:15+00:00",  
      "updated\_at": "2026-10-13T22:47:15+00:00"  
    }  
  \]  
} 

**GET**  
[/v2/admin/fees/{fee\_id}](http://127.0.0.1:8000/docs#/admin-pricing/get_fee_v2_admin_fees__fee_id__get)  
Get Fee

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/fees/8c9e3ad4-f883-48b6-9830-27bf54e01b44' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "id": "8c9e3ad4-f883-48b6-9830-27bf54e01b44",  
  "company\_id": "be-co-kokomo",  
  "name": "service fee",  
  "code": null,  
  "scope\_type": "company",  
  "scope\_id": null,  
  "calculation": "fixed",  
  "amount\_cents": 1500,  
  "percent": null,  
  "basis": "per\_charter",  
  "taxable": true,  
  "sort\_order": 0,  
  "effective\_from": null,  
  "effective\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:47:15+00:00",  
  "updated\_at": "2026-10-13T22:47:15+00:00"  
} 

Same patch endpoint to update any 

### **`POST /v2/admin/taxes`**

Feature: Create a Tax Rule

### **1\. What does this endpoint do?**

This endpoint allows an administrator to configure taxes that may apply to yacht bookings.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/taxes' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '  
{  
  "name": "Test Charter Tax",  
  "tax\_type": "percentage",  
  "percent": 6  
}  
' 

Response 

{  
  "id": "b0b20c6a-0c09-4367-8924-ccb26b3e5f2e",  
  "company\_id": "be-co-kokomo",  
  "name": "Test Charter Tax",  
  "code": null,  
  "jurisdiction": null,  
  "percent": "6.000",  
  "is\_inclusive": false,  
  "is\_compound": false,  
  "applies\_to\_base": true,  
  "applies\_to\_addons": true,  
  "applies\_to\_fees": true,  
  "applies\_to\_gratuity": false,  
  "scope\_type": "company",  
  "scope\_id": null,  
  "sort\_order": 0,  
  "effective\_from": null,  
  "effective\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:52:52+00:00",  
  "updated\_at": "2026-10-13T22:52:52+00:00"  
} 

**GET**  
[/v2/admin/taxes/{tax\_id}](http://127.0.0.1:8000/docs#/admin-pricing/get_tax_v2_admin_taxes__tax_id__get)  
Get Tax

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/taxes/b0b20c6a-0c09-4367-8924-ccb26b3e5f2e' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response 

{  
  "id": "b0b20c6a-0c09-4367-8924-ccb26b3e5f2e",  
  "company\_id": "be-co-kokomo",  
  "name": "Test Charter Tax",  
  "code": null,  
  "jurisdiction": null,  
  "percent": "6.000",  
  "is\_inclusive": false,  
  "is\_compound": false,  
  "applies\_to\_base": true,  
  "applies\_to\_addons": true,  
  "applies\_to\_fees": true,  
  "applies\_to\_gratuity": false,  
  "scope\_type": "company",  
  "scope\_id": null,  
  "sort\_order": 0,  
  "effective\_from": null,  
  "effective\_to": null,  
  "status": "active",  
  "archived\_at": null,  
  "created\_at": "2026-10-13T22:52:52+00:00",  
  "updated\_at": "2026-10-13T22:52:52+00:00"  
} 

**PATCH**  
[/v2/admin/taxes/{tax\_id}](http://127.0.0.1:8000/docs#/admin-pricing/update_tax_v2_admin_taxes__tax_id__patch)  
Update Tax

Same to update 