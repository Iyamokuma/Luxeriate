-- ============================================================================
-- Luxuriate's real collection points, terms and conditions and official
-- contact details, as supplied by the business on 2026-12-06.
-- All of it stays editable in Admin → Settings.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Collection points: Port Harcourt and Benin City only. The placeholder hubs
-- from the first seed are switched off rather than deleted, so anyone who
-- already picked one keeps that record until staff move them.
-- ---------------------------------------------------------------------------
update public.collection_points
set is_active = false
where id in (
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000104',
  '00000000-0000-4000-8000-000000000105'
);

insert into public.collection_points (id, name, address, state, sort_order, is_active) values
  ('00000000-0000-4000-8000-000000000106', 'Port Harcourt', 'New Market, Borokiri, Port Harcourt', 'Rivers', 1, true),
  ('00000000-0000-4000-8000-000000000107', 'Benin City', 'No. 53 PZ Road, off Sapele Road, Benin City', 'Edo', 2, true)
on conflict (id) do update
  set name = excluded.name,
      address = excluded.address,
      state = excluded.state,
      sort_order = excluded.sort_order,
      is_active = true;

-- ---------------------------------------------------------------------------
-- Terms and conditions, and the official contact details from section 22.
-- Contact details only fill fields that are still empty, so anything already
-- entered in Admin → Settings is kept.
-- ---------------------------------------------------------------------------
update public.app_settings set
  support_email = coalesce(nullif(trim(support_email), ''), 'luxuriateenterprise@gmail.com'),
  whatsapp_number = coalesce(nullif(trim(whatsapp_number), ''), '07036928121'),
  support_phone = coalesce(nullif(trim(support_phone), ''), '08062352244'),
  terms_updated_at = now(),
  terms_content = $terms$These Terms and Conditions govern participation in the Monthly Foodstuff Contribution Scheme operated by Luxuriate Mart Limited, hereinafter referred to as "the Company".

By registering, selecting a package and making payments under the scheme, the customer acknowledges that they have read, understood and agreed to these Terms and Conditions.

## 1. Purpose of the Scheme

**1.1.** The scheme is designed to enable customers to make affordable monthly contributions towards the purchase of foodstuffs and household essentials for distribution at the end of the contribution year.

**1.2.** The scheme is a structured advance-payment arrangement for the procurement of goods and does not constitute an investment, banking, interest-bearing savings or loan scheme.

**1.3.** Contributions shall be applied towards the customer's selected foodstuff package in accordance with these Terms and Conditions.

## 2. Registration and Eligibility

**2.1.** Customers must be at least 18 years of age to participate in the scheme.

**2.2.** Customers are required to provide accurate and complete information during registration, including their full name, telephone number, email address, preferred package and delivery or collection location.

**2.3.** Customers are responsible for notifying the Company of any changes to their personal or contact information.

**2.4.** Registration is subject to acceptance of these Terms and Conditions.

## 3. Monthly Contributions and Payment Terms

**3.1.** Customers are required to make monthly contributions according to their selected foodstuff package.

**3.2.** All monthly contributions must be paid on or before the last day of each month.

**3.3.** Customers must make payments through the Company's officially approved bank accounts, payment gateways or designated payment channels.

**3.4.** Where applicable, payment processing or transaction charges shall be clearly disclosed before payment is completed.

**3.5.** Customers are encouraged to retain all payment receipts and transaction references for reconciliation purposes.

**3.6.** Payments shall be credited to the customer's account upon successful verification.

## 4. Late Payments and Default

**4.1.** Failure to make the required monthly contribution by the last day of the month shall attract a late payment fee of ₦500 for the affected month.

**4.2.** Customers who receive their salaries during the first week of the following month may be granted a grace period until the seventh day of that month, provided the Company has been notified and the arrangement approved.

**4.3.** Customers who anticipate difficulties in meeting their monthly payment obligations must notify the Company before the end of the affected month.

**4.4.** Repeated failure to meet payment obligations may result in a review, suspension or adjustment of the customer's selected package.

**4.5.** Any outstanding contributions and applicable charges must be reconciled before the final distribution of foodstuffs.

## 5. Payment Confirmation and Verification

**5.1.** Customers making manual bank transfers are required to submit proof of payment through any of the following official communication channels:

- Telephone/WhatsApp: 07036928121
- Telephone/WhatsApp: 08062352244
- Email: luxuriateenterprise@gmail.com

**5.2.** Payments made through the Company's automated payment platform may be confirmed electronically.

**5.3.** Customers must promptly report any payment discrepancies or missing transactions.

**5.4.** The Company shall not be responsible for payments made to unauthorised individuals or unofficial accounts, except where liability arises from the Company's own actions, negligence or applicable law.

## 6. Cancellation, Withdrawal and Refund Policy

**6.1.** Customers who wish to withdraw from the scheme must submit a formal request through the Company's official communication channels.

**6.2.** Refund requests submitted on or before 30 June of the applicable contribution year shall attract a cancellation deduction equivalent to one month's contribution under the customer's selected package, subject to applicable consumer protection laws and reasonable cancellation costs.

**6.3.** From 1 July, voluntary withdrawal and refund requests shall generally not be accepted due to procurement planning, supplier commitments and other operational arrangements.

**6.4.** The restriction on refunds shall not affect customers' statutory rights, including remedies arising from the Company's failure to fulfil its contractual obligations.

**6.5.** Approved refunds shall be processed within 30 business days following verification and approval of the request.

**6.6.** Refunds shall ordinarily be made to a verified bank account belonging to the registered customer.

**6.7.** Customers experiencing exceptional circumstances may submit a written request for consideration by management.

## 7. Foodstuff Packages and Price Fluctuations

**7.1.** The contents, quantities, brands and specifications of foodstuff packages are subject to prevailing market conditions, inflation, product availability and supplier pricing.

**7.2.** Where there is a significant increase in the cost of foodstuffs, the Company may reasonably adjust the contents or quantities of the selected package.

**7.3.** Where market prices decrease sufficiently, additional items or quantities may be included in the customer's package.

**7.4.** Where a particular product becomes unavailable, the Company may substitute it with a product of comparable quality and value.

**7.5.** The Company shall communicate material changes to package contents before distribution and provide appropriate remedies where required by law.

**7.6.** All adjustments shall be made fairly, transparently and in good faith.

## 8. Package Upgrades, Downgrades and Transfers

**8.1.** Customers who wish to upgrade or downgrade their selected package must submit a formal request to the Company within the first six months.

**8.2.** Package changes are subject to management approval, payment reconciliation and existing procurement commitments.

**8.3.** Customers may be permitted to transfer their participation to another individual, subject to verification and written approval.

**8.4.** Unauthorised transfers of customer accounts or contributions shall not be recognised.

## 9. Final Payment Deadline

**9.1.** All outstanding contributions, including the December contribution, must be received on or before 20 November of the applicable contribution year.

**9.2.** This deadline is necessary to enable the procurement and logistics teams to complete purchasing, packaging, quality checks and distribution arrangements efficiently.

**9.3.** Failure to complete payments by the stipulated deadline may result in delayed distribution or an adjustment of the customer's package to reflect the total amount paid.

**9.4.** Any such adjustment shall be communicated to the customer.

## 10. Food Quality and Safety

**10.1.** The Company is committed to providing foodstuffs that are safe, wholesome and of acceptable quality.

**10.2.** Reasonable quality assurance measures shall be undertaken during procurement, storage, packaging and distribution.

**10.3.** Customers are encouraged to inspect their packages upon collection or delivery.

**10.4.** Missing items, damaged products, contaminated foodstuffs or quality concerns should be reported promptly, preferably within 48 hours of receipt, with supporting evidence where reasonably available.

**10.5.** Verified complaints shall be addressed through appropriate replacement, correction, refund or other remedies required by applicable law.

**10.6.** The recommended reporting period shall not invalidate statutory consumer rights or complaints relating to defects that could not reasonably have been identified upon delivery.

**10.7.** Customers are responsible for the appropriate storage and handling of foodstuffs after collection or delivery.

## 11. Distribution, Collection and Delivery

**11.1.** Distribution dates, collection centres and delivery arrangements shall be communicated through the Company's official channels.

**11.2.** Customers must present the required identification or collection confirmation before receiving their packages.

**11.3.** Customers who are unable to collect their packages personally may authorise a representative, subject to appropriate verification.

**11.4.** Delivery outside the designated state of operation shall be subject to prior discussion, availability and agreement on applicable transportation charges.

**11.5.** Additional delivery charges shall be communicated to and accepted by the customer before dispatch.

**11.6.** Customers who are unable to collect their packages on the scheduled date must notify the Company in advance.

**11.7.** Where packages remain uncollected, the Company shall contact the customer to arrange alternative collection or delivery. Reasonable storage charges may apply where disclosed and agreed.

## 12. Customer Responsibilities

Customers are expected to:

- Provide accurate registration and payment information.
- Make contributions within the stipulated deadlines.
- Retain evidence of all payments.
- Use only authorised payment channels.
- Communicate payment difficulties promptly.
- Review official announcements and distribution updates.
- Treat employees, representatives and other customers respectfully.
- Refrain from fraudulent activities, false payment claims or unauthorised transactions.

## 13. Company Responsibilities

Luxuriate Mart Limited shall endeavour to:

- Maintain accurate records of customer contributions.
- Provide transparent information regarding packages, charges and payment obligations.
- Procure foodstuffs from reputable suppliers.
- Implement appropriate food quality and safety measures.
- Communicate material changes and operational updates promptly.
- Handle customer complaints fairly and professionally.
- Protect customers' personal information.
- Fulfil its contractual obligations in accordance with applicable laws.

## 14. Data Protection and Privacy

**14.1.** The Company shall collect and process customers' personal information for legitimate purposes, including registration, payment verification, account management, customer support and distribution.

**14.2.** Personal information shall be handled in accordance with the Nigeria Data Protection Act 2023 and other applicable data protection requirements.

**14.3.** Customer information shall not be sold or disclosed to unauthorised third parties.

**14.4.** Information may be shared with authorised payment processors, logistics providers, regulatory authorities or other service providers where necessary and legally permitted.

**14.5.** Customers may exercise their applicable rights regarding access, correction and deletion of personal information, subject to lawful record-keeping requirements.

**14.6.** The Company shall implement reasonable technical and organisational measures to protect customer information.

**14.7.** Promotional communications shall be managed in accordance with applicable privacy and marketing requirements, including customers' rights to opt out.

## 15. Fraud Prevention and Account Security

**15.1.** Customers must not share passwords, payment authentication codes or other confidential account credentials with unauthorised individuals.

**15.2.** The Company shall never request customers to disclose their banking PINs, passwords or one-time passwords.

**15.3.** Suspected fraudulent transactions may be investigated, and affected accounts may be temporarily restricted where reasonably necessary.

**15.4.** Customers shall be notified of relevant restrictions and provided with an opportunity to resolve discrepancies, where legally permissible.

## 16. Force Majeure

**16.1.** The Company shall not be held responsible for delays caused by circumstances reasonably beyond its control, including:

- Natural disasters and severe weather conditions.
- Government restrictions or regulatory changes.
- Civil unrest or public emergencies.
- Transportation disruptions.
- Major supply chain interruptions.
- Widespread technical or payment system failures.

**16.2.** Where such circumstances arise, the Company shall notify affected customers and take reasonable steps to minimise disruption.

**16.3.** Where fulfilment becomes impossible, the Company shall provide appropriate alternative arrangements or remedies in accordance with applicable law.

## 17. Limitation of Liability

**17.1.** The Company shall not be responsible for losses arising solely from inaccurate information provided by customers, unauthorised payments or improper handling and storage of foodstuffs after delivery.

**17.2.** Nothing in these Terms and Conditions shall exclude or restrict liability for fraud, negligence, unsafe products or any other liability that cannot lawfully be excluded.

**17.3.** Nothing in these Terms and Conditions shall remove or restrict customers' statutory consumer protection rights.

## 18. Complaints and Dispute Resolution

**18.1.** Customers are encouraged to submit complaints through the Company's official telephone numbers or email address.

**18.2.** The Company shall aim to acknowledge complaints within two business days and resolve them within ten business days, where reasonably practicable.

**18.3.** Where additional investigation is required, the customer shall be informed of the expected resolution timeline.

**18.4.** Both parties shall endeavour to resolve disputes amicably through communication, negotiation or mediation.

**18.5.** Where an amicable resolution cannot be reached, either party may seek assistance from the appropriate regulatory authority or a court of competent jurisdiction.

## 19. Governing Law

**19.1.** These Terms and Conditions shall be governed by the applicable laws of the Federal Republic of Nigeria.

**19.2.** The Company shall operate in accordance with applicable consumer protection, food safety, data protection and business regulatory requirements.

## 20. Amendments to Terms and Conditions

**20.1.** The Company reserves the right to review and update these Terms and Conditions to reflect operational, legal or regulatory requirements.

**20.2.** Material changes shall be communicated to customers through appropriate official communication channels.

**20.3.** Changes shall not be applied retrospectively to unfairly disadvantage existing customers.

**20.4.** Where a material change affects an existing contractual obligation, appropriate notice, consent or remedies shall be provided as required by law.

## 21. Acceptance of Terms and Conditions

By registering and accepting these Terms and Conditions, the customer confirms that:

- They have read and understood the provisions contained in this document.
- They voluntarily agree to participate in the Monthly Foodstuff Contribution Scheme.
- They understand the payment deadlines, cancellation policy and package adjustment provisions.
- They agree to fulfil their obligations under the scheme.

## 22. Official Contact Information

**Luxuriate Mart Limited**
Telephone/WhatsApp: 07036928121 or 08062352244
Email: luxuriateenterprise@gmail.com

## Our Commitment to You

At Luxuriate International Mart Limited, we are committed to affordability, quality, transparency, integrity and customer satisfaction. Our goal is to make foodstuff procurement convenient and financially manageable for every household.

Thank you for choosing us. We look forward to a rewarding and successful relationship with you.

**Luxuriate International Mart Limited**
Bringing flavour, goodness and abundance to every kitchen.
$terms$
where id = 1;
