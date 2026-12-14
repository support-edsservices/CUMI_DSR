// File: frontend/app/shipment-register/schema.ts
export type Row = Record<string, string>;
export type FormData = Record<string, Row[]>;
export type Field = { key: string; label: string; type: string; options: string[] };
export type Table = { name: string; title: string; fields: Field[] };

// "Column:Label:type" separated by "|". type: d = date, n = number, c = yes/no tick, f = file attachment, s=A,B = dropdown
const t = (name: string, title: string, spec: string): Table => ({
  name,
  title,
  fields: `${spec}|AttachmentLink:Attachment link:f`.split('|').map((part) => {
    const [key, label, type = 't'] = part.split(':');
    return { key, label, type: type[0], options: type.startsWith('s=') ? type.slice(2).split(',') : [] };
  }),
});
const YN = 's=YES,NO';

// In the same order as the 14 database tables
export const TABLES: Table[] = [
  t('Shipment', 'Shipment', 'ShipmentNo:Shipment no|Category:Category:s=Alumina,Non Alumina|Div:Division|Supplier:Supplier|Material:Material|Status:Status:s=Pending Shipment,In Transit,At Port,Customs Clearance,Arrived'),
  t('PurchaseOrder', 'Purchase order', 'PONumber:PO number|POCreatedDate:PO created date:d|POAuthDate:PO authorised date:d|VendorCode:Vendor code|VendorName:Vendor name|TotalPOValue:Total PO value:n|CountryOfOrigin:Country of origin|POCurrency:PO currency|ExchangeRate:Rate (₹ per 1 unit):n|PaymentTerms:Payment terms|IncoTerms:Inco terms:f|DeliveryDateETD:Delivery date (ETD):d|ExpectedDateETA:Expected date (ETA):d|HasProformaInvoice:Proforma invoice required:c|PaymentStatus:Payment status:s=Paid,Unpaid,Sample,Advance,Partial,2 Way,SR Date'),
  t('ProformaInvoice', 'Proforma invoice', 'ProformaInvoiceNo:Proforma invoice no|ProformaInvoiceDate:Proforma date:d|ProformaInvoiceValue:Proforma value:n|ProformaInvoiceCurrency:Currency|IsPaymentCompleted:Payment completed:c'),
  t('CommercialInvoice', 'Commercial invoice', 'CommercialInvoiceNo:Invoice no|CommercialInvoiceDate:Invoice date:d|CommercialInvoiceValue:Invoice value:n|CommercialInvoiceCurrency:Currency|DueDateOfPayment:Payment due date:d|DueDays:Due days:n'),
  t('BillOfEntry', 'Bill of entry', 'BOENumber:BOE number|BOEDate:BOE date:d|DutyType:Duty type:s=Deferred,Normal|DutyTypeDate:Duty type date:d|CommunicateToAccounts:Communicate to accounts|CommunicatedDate:Communicated date:d|DutyChallanNo:Duty challan no|DutyValue:Duty value:n|PaidDate:Paid date:d|Port:Port|BOECurrency:BOE currency|BOEValue:BOE value:n'),
  t('Transport', 'Transport', 'ShipmentMode:Mode of shipment:s=Sea,Air,Courier,Road,Train|BLNo:BL no|BLDate:BL date:d|BL_MAWBNo:MAWB no|BL_MAWBDate:MAWB date:d|HBL_HAWBNo:HBL / HAWB no|HBL_HAWBDate:HBL / HAWB date:d|FreightForwarderName:Freight forwarder|VesselFlightName:Vessel / flight|Liner:Liner|PortOfDispatch:Port of dispatch|PortOfDelivery:Port of delivery'),
  t('PaymentBank', 'Payment workflow', 'PaymentWorkflowNo:Workflow no|PaymentWorkflowDate:Workflow date:d'),
  t('BankDetails', 'Bank details', 'BankAccNo:Bank account no|IBANNo:IBAN no|Swift:SWIFT|BOAIdNo:BOA ID no|BOADate:BOA date:d|BOAValue:BOA value:n|BOACurrency:BOA currency|RemittanceNo:Remittance no|RemittanceDate:Remittance date:d|RemittanceValue:Remittance value:n'),
  t('GRNDocuments', 'GRN and documents', `GRNNumber:GRN number|GRNDate:GRN date:d|CargoClearanceNo:Cargo clearance no|CargoClearanceDate:Cargo clearance date:d|GRNValueInPOCurr:GRN value (PO currency):n|SupplierOrigInvoiceReceipt:Original invoice received:${YN}|SupplierCOAReceipt:Supplier COA received:${YN}|FTAApplicable:FTA applicable:${YN}|FTAReceipt:FTA received:${YN}|SupplierInvoiceReceivedDate:Invoice received date:d|CourierName:Courier name|CourierDocNumber:Courier doc number|CourierDocDate:Courier doc date:d`),
  t('LetterOfCredit', 'Letter of credit', 'LCRequestDate:LC request date:d|LCDraftDate:LC draft date:d|LCReleaseDate:LC release date:d|LCOpeningCharges:LC opening charges:n|AmendmentCharges:Amendment charges:n'),
  t('Freight', 'Freight', 'ImportFreightCharges:Import freight charges:n'),
  t('EPCG', 'EPCG', 'EPCGNo:EPCG no|EPCGDate:EPCG date:d|EPCGValue:EPCG value:n|UsageValue:Usage value:n|UsageDate:Usage date:d'),
  t('ScripDetails', 'Scrip details', 'ScripNo:Scrip no|ScripValue:Scrip value:n|ScripPort:Scrip port|UsageDate:Usage date:d|UsageValue:Usage value:n'),
  t('CHAAgent', 'CHA agent', 'CHAAgentName:CHA agent name|CHAAgentVendorCode:CHA vendor code|ClearingCharges:Clearing charges:n|DeliveryOrderCharges:Delivery order charges:n|CFS_AAICharges:CFS / AAI charges:n|ImportDutyCharges:Import duty charges:n|LocalTransportCharges:Local transport charges:n|Storage:Storage:n|Demurrage:Demurrage:n|Detention:Detention:n'),
];