---

## **Endpoint 1 — Create a Document Template**

**POST `/v2/admin/document-templates`**

### **Purpose**

Creates a reusable master document, such as a charter agreement, liability waiver, or safety acknowledgment.

A document template is **not tied to one customer**. The same template can be used for multiple bookings.

### **Request cURL**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/admin/document-templates' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "code": "WANDERLUST\_CHARTER\_AGREEMENT",  
    "name": "Wanderlust Charter Agreement",  
    "version": 1,  
    "status": "published",  
    "body": "YACHT CHARTER AGREEMENT\\n\\nCustomer: {{customer\_name}}\\nBooking Reference: {{booking\_reference}}\\nDeparture: {{starts\_at}}\\nNumber of Guests: {{party\_size}}\\n\\nBy signing this agreement, the customer acknowledges the yacht charter terms, safety instructions, and applicable cancellation policy.\\n\\nCustomer Signature: \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\\nDate: \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_"  
  }'

### **Actual Response — BK-1009 Testing**

{  
  "id": "83b4a7b4-92ff-4903-aa0a-9fc5a02f7fc6",  
  "company\_id": "be-co-kokomo",  
  "code": "WANDERLUST\_CHARTER\_AGREEMENT",  
  "version": 1,  
  "name": "Wanderlust Charter Agreement",  
  "kind": "liability\_waiver",  
  "status": "published",  
  "in\_use": false,  
  "merge\_fields": \[  
    "customer\_name",  
    "booking\_reference",  
    "starts\_at",  
    "Party\_size"

  \]  
}

*Response excerpt; the actual response also contained the document body, timestamps, and other metadata.*

### **Explanation**

* `id`: Unique master template ID.  
* `code`: Identifier for this agreement.  
* `version`: Template version.  
* `body`: Text of the agreement.  
* `merge_fields`: Placeholder fields that Aquasync fills using booking information.  
* `published`: The template is available for use.  
* `in_use`: Indicates whether the template is already used by booking documents.

**Test result:** Passed.

---

## **Endpoint 2 — Assign Document to a Tour Type**

**POST — Tour-type document association endpoint**

### **Purpose**

Defines which document a customer must sign when booking a particular tour type.

For example, every booking of the Private Half-Day Charter requires the Wanderlust Charter Agreement.

### **Request Data**

{  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "document\_template\_id": "83b4a7b4-92ff-4903-aa0a-9fc5a02f7fc6",  
  "is\_required": true,  
  "required\_before\_confirmation": true,  
  "sort\_order": 0,  
  "status": "active"  
}

The above JSON was used successfully. To construct its cURL, use the exact association POST URL shown in your current Swagger; the full URL was not captured in the test.

### **Actual Response**

{  
  "id": "151fda40-10b0-4837-87bf-5b782abfa13e",  
  "company\_id": "be-co-kokomo",  
  "tour\_type\_id": "8a5b357b-d0d7-4a54-97ea-f860e195f7df",  
  "document\_template\_id": "83b4a7b4-92ff-4903-aa0a-9fc5a02f7fc6",  
  "is\_required": true,  
  "required\_before\_confirmation": true,  
  "sort\_order": 0,  
  "status": "active"  
}

### **Explanation**

* `is_required: true`: The customer must complete the document according to the configured signing requirements.  
* `required_before_confirmation: true`: The booking cannot be confirmed until this document is signed.  
* `status: active`: The association is active.

**Test result:** Passed.

---

## **Endpoint 3 — Create a Booking and Generate Documents**

**POST `/v2/bookings`**

### **Purpose**

Creates a booking and automatically generates the documents associated with its tour type.

### **Request cURL — Representative Test Payload**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/bookings' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "customer\_id": "c716d2d6-72b9-4356-94cc-c77cdbc77573",  
    "availability\_id": "303cad85-6760-4774-aec0-715e8b508188",  
    "offering\_id": "23dcb94d-c041-4c18-beb4-08fc30c2875f",  
    "party\_size": 2,  
    "starts\_at": "2027-01-05T14:00:00Z",  
    "ends\_at": "2027-01-05T18:00:00Z",  
    "duration\_minutes": 240,  
    "charter\_mode": "exclusive",  
    "status": "hold",  
    "currency": "usd",  
    "deposit\_due\_cents": 130010,  
    "price\_lines": \[  
      {  
        "kind": "base",  
        "label": "Wanderlust Half-Day Charter",  
        "basis": "per\_charter",  
        "quantity": 1,  
        "unit\_amount\_cents": 250000,  
        "amount\_cents": 250000  
      },  
      {  
        "kind": "fee",  
        "label": "Service Fee",  
        "basis": "per\_charter",  
        "quantity": 1,  
        "unit\_amount\_cents": 1500,  
        "amount\_cents": 1500  
      },  
      {  
        "kind": "tax",  
        "label": "Test Charter Tax (6%)",  
        "basis": "flat",  
        "amount\_cents": 13581  
      },  
      {  
        "kind": "tax",  
        "label": "Sales Tax (8.875%)",  
        "basis": "flat",  
        "amount\_cents": 20089  
      },  
      {  
        "kind": "discount",  
        "label": "WANDER10 Discount",  
        "basis": "flat",  
        "amount\_cents": \-25150  
      }  
    \],  
    "source": "website",  
    "notes": "Testing mandatory agreement signing before booking confirmation"  
  }'

**Important:** This is a representative creation payload using BK-1009 data. BK-1009 already exists, so do not replay it expecting the same booking or availability to be reusable. Use a fresh departure for another test.

### **Actual Response — Before Document Generation Fix**

{  
  "id": "56fba09d-deaf-481d-8dcd-0d2d10014e24",  
  "reference": "BK-1009",  
  "status": "hold",  
  "customer\_name": "Daniel Carter Test",  
  "party\_size": 2,  
  "total\_cents": 260020,  
  "deposit\_due\_cents": 130010,  
  "money": {  
    "paid\_cents": 0,  
    "balance\_cents": 260020,  
    "payment\_state": "unpaid",  
    "deposit\_satisfied": false  
  }  
}

### **Expected Behavior After the Fix**

The developer has added document-generation information to new booking responses.

A new booking should now include its document ID, signing token, and signing URL.

Illustrative response structure:

{  
  "id": "\<new\_booking\_id\>",  
  "status": "hold",  
  "documents": \[  
    {  
      "id": "\<new\_document\_id\>",  
      "sign\_token": "\<generated\_sign\_token\>",  
      "sign\_url": "\<generated\_sign\_url\>"  
    }  
  \]  
}

This is a schema illustration, not an actual response from BK-1009. Your existing booking was created before the fix and its missing document was generated later.

**Test result:** Booking creation passed; document creation for BK-1009 was verified through the recovery path.

---

## **Endpoint 4 — List Booking Documents**

**GET `/v2/bookings/{booking_id}/documents`**

### **Purpose**

Shows all documents attached to a booking, whether they are signed, and whether they block confirmation or check-in.

### **Request cURL**

curl \-X GET \\  
  'http\://127.0.0.1:8000/v2/bookings/56fba09d-deaf-481d-8dcd-0d2d10014e24/documents' \\  
  \-H 'X-Company-Id: be-co-kokomo'

### **Actual Response — Before Signing**

{  
  "documents": \[  
    {  
      "id": "ef2e25ec-8402-4033-be1a-6a14e47ef774",  
      "booking\_id": "56fba09d-deaf-481d-8dcd-0d2d10014e24",  
      "name": "Wanderlust Charter Agreement",  
      "status": "pending",  
      "is\_required": true,  
      "required\_before\_confirmation": true,  
      "signed\_at": null  
    }  
  \],  
  "summary": {  
    "total": 1,  
    "signed": 0,  
    "pending": 1,  
    "declined": 0,  
    "outstanding\_required": 1,  
    "all\_signed": false  
  },  
  "confirmation": {  
    "allowed": false,  
    "detail": "This booking cannot be confirmed until Wanderlust Charter Agreement is signed."  
  }  
}

*Abbreviated from your actual response.*

### **Explanation**

* `documents`: Documents associated with this booking.  
* `pending`: Awaiting customer signature.  
* `outstanding_required`: Number of required documents not completed.  
* `all_signed: false`: Required signing has not been completed.  
* `confirmation.allowed: false`: Booking confirmation is blocked.

**Test result:** Passed.

---

## **Endpoint 5 — View Customer Signing Page**

**GET `/v2/sign/{sign_token}`**

### **Purpose**

Allows the customer to open the signing link and view the agreement before signing.

### **Request cURL**

curl \-X GET \\  
  'http\://127.0.0.1:8000/v2/sign/\<SIGN\_TOKEN\>'

Replace `<SIGN_TOKEN>` locally with a fresh token issued for a pending document.

### **Expected Behavior**

The signing page should present the agreement or its signing interface for that specific document.

The customer should be able to review the agreement before submitting a signature.

The exact response format (HTML or another representation) has not been verified from your Swagger responses.

**Test status:** Not yet tested.

---

## **Endpoint 6 — Submit Customer Signing Page**

**POST `/v2/sign/{sign_token}`**

### **Purpose**

Processes the signature submitted through the customer's signing page.

### **Example Workflow**

1. Daniel receives an agreement signing link.  
2. Daniel opens the link and reads the agreement.  
3. Daniel provides the required signing details.  
4. The signing page calls this POST endpoint.  
5. The backend verifies the signing token and stores the signature.

### **Request cURL — Route Only**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/sign/\<SIGN\_TOKEN\>' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '\<BODY\_FROM\_SWAGGER\_SCHEMA\>'

The exact request-body fields for this endpoint were not provided, so the example intentionally leaves them unspecified. Use the request schema displayed in Swagger. This endpoint may use a different content type.

### **Expected Result**

* Signature is accepted when the token and submission are valid.  
* Booking document changes to `signed`.  
* Signed metadata is stored.  
* Reopening or resubmitting an already-used token should follow the backend's documented token rules.

**Test status:** Not yet tested.

---

## **Endpoint 7 — Sign a Document Through the API**

**POST `/v2/documents/{document_id}/sign`**

### **Purpose**

Signs a particular booking document directly through the API using its document ID and signing token.

This is the endpoint successfully used for Booking BK-1009.

### **Request cURL**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/documents/ef2e25ec-8402-4033-be1a-6a14e47ef774/sign' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "signer\_name": "Daniel Carter Test",  
    "signer\_email": "daniel.carter@example.com",  
    "sign\_token": "\<VALID\_SIGN\_TOKEN\>"  
  }'

Replace the placeholder with a new valid token when performing a new test. Do not reuse the already-completed BK-1009 signature.

### **Actual Response — BK-1009**

{  
  "id": "ef2e25ec-8402-4033-be1a-6a14e47ef774",  
  "booking\_id": "56fba09d-deaf-481d-8dcd-0d2d10014e24",  
  "name": "Wanderlust Charter Agreement",  
  "is\_required": true,  
  "required\_before\_confirmation": true,  
  "status": "signed",  
  "signed\_at": "2026-10-25T13:22:44+00:00",  
  "signer\_name": "Daniel Carter Test",  
  "signer\_email": "daniel.carter@example.com",  
  "signer\_ip": "127.0.0.1",  
  "signature\_provider": "builtin",  
  "content\_verified": true  
}

*Response excerpt from the successful signing test.*

### **Explanation**

* `status: signed`: The agreement was successfully signed.  
* `signed_at`: Timestamp of signing.  
* `signer_name`: Person who signed.  
* `signature_provider: builtin`: Built-in signing method.  
* `content_verified: true`: The content verification check passed.

**Test result:** Passed.

---

## **Endpoint 8 — Decline a Document**

**POST `/v2/documents/{document_id}/decline`**

### **Purpose**

Allows a customer to reject an agreement rather than signing it.

### **Request cURL — Example from Test Guide**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/documents/\<NEW\_PENDING\_DOCUMENT\_ID\>/decline' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "reason": "Customer disagrees with liability terms"  
  }'

### **Expected Behavior**

The agreement should become declined, and confirmation should remain blocked if the agreement is required before confirmation.

Use a separate pending test document because BK-1009 has already been signed.

**Test status:** Not yet tested.

---

## **Endpoint 9 — Reissue Document Signing Link**

**POST — Admin document reissue route**

### **Purpose**

Generates a fresh signing link and token for an existing document.

This is especially useful when the customer loses their original signing link or the original token is unavailable.

### **Actual Response — BK-1009**

{  
  "document\_id": "ef2e25ec-8402-4033-be1a-6a14e47ef774",  
  "sign\_token": "\<REDACTED\>",  
  "sign\_url": "http\://localhost:8000/sign/\<REDACTED\>",  
  "token\_expires\_at": null  
}

This reflects your successful reissue response with the sensitive token redacted. The exact admin request URL was not captured.

### **Explanation**

* `document_id`: Existing booking document.  
* `sign_token`: Token allowing the holder to access the signing flow.  
* `sign_url`: Customer-facing signing URL.  
* `token_expires_at`: Expiration information, if applicable.

**Test result:** Passed.

---

## **Endpoint 10 — Void a Booking Document**

**POST `/v2/admin/documents/{document_id}/void`**

### **Purpose**

Invalidates a booking document when it must no longer be used.

For example, if the agreement was issued incorrectly, an admin can void it.

### **Request cURL — Example**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/admin/documents/\<TEST\_DOCUMENT\_ID\>/void' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "reason": "Agreement issued incorrectly"  
  }'

### **Expected Behavior**

The document should become voided. A voided agreement must not satisfy a mandatory confirmation-signing requirement.

The exact response fields have not yet been verified. Use a separate test document rather than voiding BK-1009's signed agreement.

**Test status:** Not yet tested.

---

## **Endpoint 11 — Assign Captain**

**POST `/v2/admin/bookings/{booking_id}/assignments`**

### **Purpose**

Assigns a captain or other required crew member before booking confirmation.

This is an existing Aquasync function, separate from document signing.

### **Request cURL**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/admin/bookings/56fba09d-deaf-481d-8dcd-0d2d10014e24/assignments' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "assignee\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
    "role": "captain"  
  }'

### **Actual Response**

{  
  "id": "0ed0ca46-4718-4bc1-bd62-952841ce9836",  
  "booking\_id": "56fba09d-deaf-481d-8dcd-0d2d10014e24",  
  "assignee\_type": "crew",  
  "assignee\_id": "fba30ea7-63b3-4e6d-a000-18c9068befd5",  
  "role": "captain",  
  "status": "proposed"  
}

**Test result:** Passed.

---

## **Endpoint 12 — Confirm Booking**

**POST `/v2/bookings/{id}/status`**

### **Purpose**

Changes the booking status after the backend verifies all mandatory conditions.

For BK-1009, the required conditions included:

* Valid availability and booking hold.  
* An assigned captain.  
* A signed mandatory charter agreement.

### **Request cURL**

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/bookings/56fba09d-deaf-481d-8dcd-0d2d10014e24/status' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "status": "confirmed"  
  }'

### **Actual Response — Before Signing**

HTTP 409:

{  
  "detail": {  
    "status": 409,  
    "code": "REQUIRED\_DOCUMENTS\_PENDING",  
    "detail": "This booking cannot be confirmed until Wanderlust Charter Agreement is signed.",  
    "outstanding": \[  
      {  
        "id": "ef2e25ec-8402-4033-be1a-6a14e47ef774",  
        "template\_code": "WANDERLUST\_CHARTER\_AGREEMENT",  
        "name": "Wanderlust Charter Agreement",  
        "status": "pending",  
        "detail": null  
      }  
    \]  
  }  
}

### **Actual Response — After Signing**

The booking was confirmed successfully.

Relevant response fields:

{  
  "id": "56fba09d-deaf-481d-8dcd-0d2d10014e24",  
  "reference": "BK-1009",  
  "status": "confirmed",  
  "confirmed\_at": "2026-10-25T13:23:52.980000+00:00",  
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

The booking was successfully confirmed because the required document was signed and a captain had been assigned.

No payment was recorded, which is allowed by Aquasync's independent booking and payment model.

**Test result:** Passed.

---

## **Admin Email Notification**

When a hold booking transitions to confirmed, the updated backend is designed to issue a confirmation email to the configured administrator.

**Expected subject:** `Booking confirmed BK-1009`

The notification is processed through the backend's existing notification and retry pipeline.

The booking confirmation API succeeded, but actual email delivery to Gmail has not yet been independently verified.

---

## **Final Workflow Test Summary**

| Test | Result |
| ----- | ----- |
| Create document template | Passed |
| Assign required document to tour type | Passed |
| Create held booking | Passed |
| Recover missing booking document | Passed |
| Retrieve pending document | Passed |
| Confirmation rejected without captain | Passed |
| Assign captain | Passed |
| Confirmation rejected without document signature | Passed |
| Reissue signing token | Passed |
| Sign document through direct API | Passed |
| Confirm booking after signing | Passed |
| GET customer signing page | Not yet tested |
| POST customer signing page | Not yet tested |
| Decline document | Not yet tested |
| Void document | Not yet tested |
| Confirm Gmail email delivery | Not yet verified |

## **Important Test Conclusions**

1. Mandatory document validation is functioning correctly for BK-1009.  
2. The missing document was successfully generated for this older booking during the confirmation flow.  
3. A valid signing token was issued and the agreement was successfully signed.  
4. Captain assignment remains enforced.  
5. Booking confirmation succeeded only after the observed requirements were satisfied.  
6. Automatic document generation at initial booking creation still deserves a fresh-booking manual test after the developer's fix.  
7. Customer signing-page submission and the decline/void paths remain untested.

**Overall result:** The main mandatory signing and booking confirmation flow has passed manual testing. The remaining customer signing-page and document exception workflows require separate tests.

| Endpoint | Purpose | Test Status |
| ----- | ----- | ----- |
| `GET /v2/sign/{sign_token}` | View signing page | Passed |
| `POST /v2/sign/{sign_token}` | Submit signature | Passed |
| `POST /v2/documents/{document_id}/decline` | Decline agreement | Not tested |
| `POST /v2/admin/documents/{document_id}/void` | Void agreement | Not tested |

## **1\. GET `/v2/sign/{sign_token}`**

Purpose: Allows a customer to open their unique signing link and view the personalized charter agreement before signing.

Request cURL

curl \-X GET \\  
  'http\://127.0.0.1:8000/v2/sign/\<SIGN\_TOKEN\>' \\  
  \-H 'Accept: text/html'

Replace `<SIGN_TOKEN>` with the signing token returned when the booking document was created. This token should be kept private.

Actual Response — BK-1010 (abbreviated)

\<\!doctype html\>  
\<html lang="en"\>  
\<head\>  
  \<title\>Wanderlust Charter Agreement\</title\>  
\</head\>  
\<body\>  
  \<main\>  
    \<h1\>Wanderlust Charter Agreement\</h1\>

    \<p\>This link expires 16 Feb 2027,  
       14:00 UTC.\</p\>

    \<div class="agreement-text"\>  
      YACHT CHARTER AGREEMENT

      Customer: Daniel Carter Test  
      Booking Reference: BK-1010  
      Departure: 2027-02-16T14:00:00+00:00  
      Number of Guests: 2  
    \</div\>

    \<form method="post"\>  
      \<input type="text"  
             name="signer\_name" required\>

      \<input type="email"  
             name="signer\_email"\>

      \<input type="checkbox"  
             name="agree"  
             value="yes" required\>

      \<button type="submit"\>  
        Agree \&amp; Sign  
      \</button\>  
    \</form\>  
  \</main\>  
\</body\>  
\</html\>

Explanation: The endpoint returns an HTML page containing the agreement and a signature form. The booking-specific merge fields are populated automatically. Viewing the page does not sign the agreement.

Test Result: Passed.

## **2\. POST `/v2/sign/{sign_token}`**

Purpose: Processes the customer's signature submitted from the HTML signing page.

Request cURL

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/sign/\<SIGN\_TOKEN\>' \\  
  \-H 'Content-Type: application/x-www-form-urlencoded' \\  
  \--data-urlencode 'signer\_name=Daniel Carter Test' \\  
  \--data-urlencode 'signer\_email=daniel.carter@example.com' \\  
  \--data-urlencode 'agree=yes'

This endpoint accepts the form fields `signer_name`, `signer_email`, and `agree=yes`, as used in the successful signing test.

Actual Response — BK-1010 (abbreviated)

\<\!doctype html\>  
\<html lang="en"\>  
\<head\>  
  \<title\>Signed\</title\>  
\</head\>  
\<body\>  
  \<main\>  
    \<h1\>Signed\</h1\>  
    \<p\>  
      Thank you —  
      \<strong\>Wanderlust Charter Agreement\</strong\>  
      was signed by Daniel Carter Test  
      on 2026-10-25T13:52:50+00:00.  
    \</p\>  
    \<p\>  
      No further action is needed.  
      You may close this page.  
    \</p\>  
  \</main\>  
\</body\>  
\</html\>

Database verification: After submission, `GET /v2/bookings/{booking_id}/documents` confirmed the Wanderlust agreement had changed to `signed`.

{  
  "id": "9542e9a7-f9b8-4d2a-a12a-556178e28801",  
  "name": "Wanderlust Charter Agreement",  
  "status": "signed",  
  "signed\_at": "2026-10-25T13:52:50+00:00",  
  "signer\_name": "Daniel Carter Test",  
  "signer\_email": "daniel.carter@example.com",  
  "signature\_provider": "builtin",  
  "content\_verified": true  
}

Verified fields extracted from the actual booking documents response.

Explanation: The backend accepts the signed agreement, records the signer's information and signing timestamp, and marks the document as signed.

Test Result: Passed.

## **3\. POST `/v2/documents/{document_id}/decline`**

Purpose: Allows a customer to refuse to sign an agreement, recording its declined status and, where supported, the reason.

Request cURL — Proposed test

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/documents/\<PENDING\_DOCUMENT\_ID\>/decline' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "reason": "Customer does not agree to the charter terms."  
  }'

The `reason` field is illustrative. Its exact request schema must be checked in Swagger before testing.

Expected Response — Illustrative, not yet verified

{  
  "id": "\<PENDING\_DOCUMENT\_ID\>",  
  "status": "declined",  
  "decline\_reason": "Customer does not agree to the charter terms.",  
  "declined\_at": "\<SERVER\_TIMESTAMP\>"  
}

Expected workflow: A pending document is declined, and the customer can no longer satisfy that document's signing requirement without an appropriate follow-up process. If the document is mandatory before confirmation, the booking should remain blocked.

Test Status: Not tested. Use a newly generated pending document rather than BK-1010's signed agreements.

## **4\. POST `/v2/admin/documents/{document_id}/void`**

Purpose: Allows an authorized administrator to invalidate a document, for example when it was issued incorrectly or must be replaced.

Request cURL — Proposed test

curl \-X POST \\  
  'http\://127.0.0.1:8000/v2/admin/documents/\<TEST\_DOCUMENT\_ID\>/void' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: application/json' \\  
  \-d '{  
    "reason": "Incorrect agreement issued."  
  }'

The exact request body and authorization requirements should be checked in Swagger.

Expected Response — Illustrative, not yet verified

{  
  "id": "\<TEST\_DOCUMENT\_ID\>",  
  "status": "voided",  
  "voided\_at": "\<SERVER\_TIMESTAMP\>"  
}

Expected workflow: The administrator voids an agreement that should no longer be used. The system should no longer treat a voided agreement as a valid signed document. Whether replacement documents are automatically created must be verified separately.

Test Status: Not tested.

## **Complete Signing Workflow**

New Booking Created

BK-1010 — Status: hold

Documents Automatically Generated

Pending signing tokens issued

Customer Signing

GET signing page, then POST signature

Tested

Document Declined

POST decline endpoint

Not tested

Admin Can Void an Invalid Document

Separate administrative action — not yet tested

Verified BK-1010 Outcome

Both agreements are signed. Document confirmation and check-in checks report `allowed: true`. The booking itself remains on hold until separately confirmed.

## **Final Verification Summary**

| Check | Result |
| ----- | ----- |
| GET signing page | Passed |
| Personalized agreement fields | Passed |
| POST signing form | Passed |
| Signature stored in booking documents | Passed |
| Two signed documents in BK-1010 | Passed |
| Document requirements for confirmation | Passed |
| Document decline | Awaiting test |
| Admin document void | Awaiting test |

Conclusion: The customer-facing signing workflow is functioning successfully for BK-1010. The remaining work in this four-endpoint group is to test document decline and administrative voiding, and capture their actual responses.

