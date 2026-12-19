/* Import Register: 14 tables linked by ShipmentNo (no primary or foreign keys).
   MySQL version. Select your database first: USE your_database; */

-- 1. Shipment
CREATE TABLE Shipment (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo      VARCHAR(30)   NOT NULL,
    Category        VARCHAR(30)   NULL,   -- Alumina / Non Alumina
    `Div`           VARCHAR(50)   NULL,
    -- Yet to Ship / Loaded / In Transit / Arrived at Port / CHA Clearance / Delivered
    Status          VARCHAR(30)   NOT NULL DEFAULT 'Pending Shipment',
    AttachmentLink  VARCHAR(1000) NULL,    -- overall shipment attachment
    KEY (Id),
    KEY (ShipmentNo)
);

-- 2. Purchase Order
CREATE TABLE PurchaseOrder (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo      VARCHAR(30)   NOT NULL,
    PONumber        VARCHAR(50)   NULL,
    POCreatedDate   DATE          NULL,
    POAuthDate      DATE          NULL,
    VendorCode      VARCHAR(30)   NULL,
    VendorName      VARCHAR(200) NULL,
    TotalPOValue    DECIMAL(18,2) NULL,
    CountryOfOrigin VARCHAR(100) NULL,
    POCurrency      VARCHAR(3)    NULL,
    PaymentTerms    VARCHAR(200) NULL,
    IncoTerms       VARCHAR(1000)   NULL,
    DeliveryDateETD DATE          NULL,
    ExpectedDateETA DATE          NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 3. Proforma Invoice
CREATE TABLE ProformaInvoice (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo              VARCHAR(30)   NOT NULL,
    ProformaInvoiceNo       VARCHAR(50)   NULL,
    ProformaInvoiceDate     DATE          NULL,
    ProformaInvoiceValue    DECIMAL(18,2) NULL,
    ProformaInvoiceCurrency VARCHAR(3)    NULL,
    IsPaymentCompleted      TINYINT(1)    NOT NULL DEFAULT 0,   -- 0 = No, 1 = Yes
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 4. Commercial Invoice & Payment Due
CREATE TABLE CommercialInvoice (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo                VARCHAR(30)   NOT NULL,
    CommercialInvoiceNo       VARCHAR(50)   NULL,
    CommercialInvoiceDate     DATE          NULL,
    CommercialInvoiceValue    DECIMAL(18,2) NULL,
    CommercialInvoiceCurrency VARCHAR(3)    NULL,
    DueDateOfPayment          DATE          NULL,
    DueDays                   INT           NULL,   -- user value; empty = calculate from PO date
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 5. Bill of Entry
CREATE TABLE BillOfEntry (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo            VARCHAR(30)   NOT NULL,
    BOENumber             VARCHAR(50)   NULL,
    BOEDate               DATE          NULL,
    DutyType              VARCHAR(20)   NULL,   -- Deferred / Normal
    DutyTypeDate          DATE          NULL,   -- "Date" in Excel
    CommunicateToAccounts VARCHAR(100) NULL,
    CommunicatedDate      DATE          NULL,   -- "Date2" in Excel
    DutyChallanNo         VARCHAR(50)   NULL,
    DutyValue             DECIMAL(18,2) NULL,
    PaidDate              DATE          NULL,
    Port                  VARCHAR(100) NULL,
    BOECurrency           VARCHAR(5)    NULL,
    BOEValue              DECIMAL(18,2) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 6. Transport
CREATE TABLE Transport (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo           VARCHAR(30)   NOT NULL,
    BL_MAWBNo            VARCHAR(50)   NULL,
    BL_MAWBDate          DATE          NULL,
    HBL_HAWBNo           VARCHAR(50)   NULL,
    HBL_HAWBDate         DATE          NULL,
    ShipmentMode         VARCHAR(20)   NULL,   -- Sea / Air / Courier / Road
    FreightForwarderName VARCHAR(200) NULL,
    VesselFlightName     VARCHAR(150) NULL,
    Liner                VARCHAR(150) NULL,
    PortOfDispatch       VARCHAR(100) NULL,
    PortOfDelivery       VARCHAR(100) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 7. Payment & Bank
CREATE TABLE PaymentBank (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo          VARCHAR(30) NOT NULL,
    PaymentWorkflowNo   VARCHAR(50) NULL,
    PaymentWorkflowDate DATE        NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 8. Bank Details
CREATE TABLE BankDetails (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo      VARCHAR(30)   NOT NULL,
    BankAccNo       VARCHAR(40)   NULL,
    IBANNo          VARCHAR(40)   NULL,
    Swift           VARCHAR(15)   NULL,
    BOAIdNo         VARCHAR(50)   NULL,
    BOADate         DATE          NULL,
    BOAValue        DECIMAL(18,2) NULL,
    BOACurrency     VARCHAR(3)    NULL,
    RemittanceNo    VARCHAR(50)   NULL,
    RemittanceDate  DATE          NULL,
    RemittanceValue DECIMAL(18,2) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 9. GRN & Documents
CREATE TABLE GRNDocuments (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo                  VARCHAR(30)   NOT NULL,
    GRNNumber                   VARCHAR(50)   NULL,
    GRNDate                     DATE          NULL,
    CargoClearanceNo            VARCHAR(50)   NULL,
    CargoClearanceDate          DATE          NULL,
    GRNValueInPOCurr            DECIMAL(18,2) NULL,
    SupplierOrigInvoiceReceipt  VARCHAR(1000)    NULL,   -- YES / NO
    SupplierCOAReceipt          VARCHAR(1000)    NULL,   -- YES / NO
    FTAApplicable               VARCHAR(1000)    NULL,   -- YES / NO
    FTAReceipt                  VARCHAR(1000)    NULL,   -- YES / NO
    SupplierInvoiceReceivedDate DATE          NULL,
    CourierName                 VARCHAR(100) NULL,
    CourierDocNumber            VARCHAR(50)   NULL,
    CourierDocDate              DATE          NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 10. LC
CREATE TABLE LetterOfCredit (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo       VARCHAR(30)   NOT NULL,
    LCRequestDate    DATE          NULL,
    LCDraftDate      DATE          NULL,
    LCReleaseDate    DATE          NULL,
    LCOpeningCharges DECIMAL(18,2) NULL,
    AmendmentCharges DECIMAL(18,2) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 11. Freight
CREATE TABLE Freight (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo           VARCHAR(30)   NOT NULL,
    ImportFreightCharges DECIMAL(18,2) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 12. EPCG
CREATE TABLE EPCG (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo VARCHAR(30)   NOT NULL,
    EPCGNo     VARCHAR(50)   NULL,
    EPCGDate   DATE          NULL,
    EPCGValue  DECIMAL(18,2) NULL,
    UsageValue DECIMAL(18,2) NULL,
    UsageDate  DATE          NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 13. Scrip Details
CREATE TABLE ScripDetails (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo VARCHAR(30)   NOT NULL,
    ScripNo    VARCHAR(50)   NULL,
    ScripValue DECIMAL(18,2) NULL,
    ScripPort  VARCHAR(100) NULL,
    UsageDate  DATE          NULL,
    UsageValue DECIMAL(18,2) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);

-- 14. CHA Agent
CREATE TABLE CHAAgent (
    Id INT NOT NULL AUTO_INCREMENT,
    ShipmentNo            VARCHAR(30)   NOT NULL,
    CHAAgentName          VARCHAR(200) NULL,
    CHAAgentVendorCode    VARCHAR(30)   NULL,
    ClearingCharges       DECIMAL(18,2) NULL,
    DeliveryOrderCharges  DECIMAL(18,2) NULL,
    CFS_AAICharges        DECIMAL(18,2) NULL,
    ImportDutyCharges     DECIMAL(18,2) NULL,
    LocalTransportCharges DECIMAL(18,2) NULL,
    Storage               DECIMAL(18,2) NULL,
    Demurrage             DECIMAL(18,2) NULL,
    Detention             DECIMAL(18,2) NULL,
    AttachmentLink VARCHAR(1000) NULL,
    KEY (Id),
    KEY (ShipmentNo)
);
GO

ALTER TABLE Shipment
    ADD COLUMN Supplier VARCHAR(200) NULL AFTER `Div`,
    ADD COLUMN Material VARCHAR(200) NULL AFTER Supplier;

-- Supplier duplicated the vendor already captured on PurchaseOrder (VendorName / VendorCode); drop it.
ALTER TABLE Shipment
    DROP COLUMN Supplier;

-- The Suppliers master list (used only for the field above in the Import Register entry form)
-- is no longer referenced there. Kept table name for reference: SupplierMaster.
DROP TABLE IF EXISTS SupplierMaster;

-- The old pre-Import-Register "Shipments" module (its own entry form, routes and tables) is
-- dead: no page links to it anymore and Alerts / Cost Analysis / the dashboard all run on the
-- Import Register (Shipment/PurchaseOrder/... + MasterData) tables instead. Dropping its tables.
DROP TABLE IF EXISTS shipment_pos;
DROP TABLE IF EXISTS shipment_invoices;
DROP TABLE IF EXISTS shipment_bls;
DROP TABLE IF EXISTS shipment_boes;
DROP TABLE IF EXISTS shipment_attachments;
DROP TABLE IF EXISTS shipment_audit;
DROP TABLE IF EXISTS invoice_payments;
DROP TABLE IF EXISTS shipments;
DROP TABLE IF EXISTS suppliers;
DROP TABLE IF EXISTS ports;
DROP TABLE IF EXISTS chas;
DROP TABLE IF EXISTS warehouses;
DROP TABLE IF EXISTS payment_term_master;
DROP TABLE IF EXISTS shipment_modes;
DROP TABLE IF EXISTS countries;
DROP TABLE IF EXISTS prw_statuses;
DROP TABLE IF EXISTS materials;
DROP TABLE IF EXISTS materialIDMaster;