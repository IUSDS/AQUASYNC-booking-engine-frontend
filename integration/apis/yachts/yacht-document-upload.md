## **Endpoint 30 — `POST /v2/admin/yachts/{yacht_id}/documents/upload`**

Phase 3 — Yacht Documents

Feature: Upload Yacht Documents to Amazon S3

### **1\. What does this endpoint do?**

This endpoint allows the administrator to upload an actual PDF or image document for a yacht.

For example, Kokomo Charters can upload Wanderlust's insurance certificate, vessel registration, or other important documentation.

Unlike Endpoint 26, which only creates a document record, this endpoint uploads the physical file and creates its associated document record.

curl \-X 'POST' \\  
  'http\://127.0.0.1:8000/v2/admin/yachts/1c82ebfa-93fc-4c10-a456-5033f7e4c4b7/documents/upload' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' \\  
  \-H 'Content-Type: multipart/form-data' \\  
  \-F 'file=@file-example\_PDF\_500\_kB.pdf;type=application/pdf' \\  
  \-F 'kind=insuranace' \\  
  \-F 'reference=string' \\  
  \-F 'issuing\_body=string' \\  
  \-F 'is\_mandatory=true' \\  
  \-F 'issued\_on=2026-10-12' \\  
  \-F 'expires\_on=2028-01-01' 

Response   
{  
  "id": "2e02cd1f-a268-4c90-aee2-2a4242189278",  
  "company\_id": "be-co-kokomo",  
  "yacht\_id": "1c82ebfa-93fc-4c10-a456-5033f7e4c4b7",  
  "kind": "insuranace",  
  "reference": "string",  
  "issuing\_body": "string",  
  "is\_mandatory": true,  
  "issued\_on": "2026-10-12",  
  "expires\_on": "2028-01-01",  
  "document\_url": null,  
  "created\_at": "2026-10-12T21:39:09+00:00",  
  "updated\_at": "2026-10-12T21:39:09+00:00",  
  "file": {  
    "has\_file": true,  
    "content\_type": "application/pdf",  
    "byte\_size": 469513,  
    "filename": "file-example\_PDF\_500\_kB.pdf",  
    "document\_url": null  
  }  
} 

## **Endpoint 31 — `GET /v2/admin/yacht-documents/{document_id}/file-info`**

Feature: Retrieve Uploaded Document Information

### **1\. What does this endpoint do?**

This endpoint checks whether a yacht document has an uploaded file and retrieves information about it without downloading the actual PDF.

curl \-X 'GET' \\  
  'http\://127.0.0.1:8000/v2/admin/yacht-documents/2e02cd1f-a268-4c90-aee2-2a4242189278/file-info' \\  
  \-H 'accept: \*/\*' \\  
  \-H 'X-Company-Id: be-co-kokomo' 

Response   
{  
  "has\_file": true,  
  "content\_type": "application/pdf",  
  "byte\_size": 469513,  
  "filename": "file-example\_PDF\_500\_kB.pdf",  
  "document\_url": null  
} 

Also have  delete endpoint 