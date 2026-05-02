const cds = require('@sap/cds');
const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const FormData = require('form-data');

module.exports = cds.service.impl(function () {

  this.on('extractData', async (req) => {
    try {
      if (!req.data.file) {
        return { success: false, error: "No file provided" };
      }

      // Base64 → Buffer
      const buffer = Buffer.from(req.data.file, 'base64');

      const form = new FormData();

      form.append('file', buffer, {
        filename: 'uploaded.pdf',
        contentType: 'application/pdf'
      });

      form.append(
        'options',
        JSON.stringify({
          clientId: 'default',
          schemaName: 'invoice_schema_copy'
        }),
        { contentType: 'application/json' }
      );

      // Create Job
      const createJobRes = await executeHttpRequest(
        { destinationName: 'document-api' },
        {
          method: 'POST',
          url: '/document-information-extraction/v1/document/jobs',
          data: form,
          headers: { ...form.getHeaders() }
        },
        { fetchCsrfToken: false }
      );

      const jobId = createJobRes.data.id;

      // Polling
      let status = "PENDING";
      let result;

      while (status === "PENDING") {
        await new Promise(r => setTimeout(r,3000));

        const jobRes = await executeHttpRequest(
          { destinationName: 'document-api' },
          {
            method: 'GET',
            url: `/document-information-extraction/v1/document/jobs/${jobId}`
          }
        );

        status = jobRes.data.status;
        result = jobRes.data;
      }

      const headerFields = result?.extraction?.headerFields || [];
      const lineItems = result?.extraction?.lineItems || [];

      const cleanHeader = {};
      headerFields.forEach(f => {
        cleanHeader[f.name] = f.value;
      });

      const cleanItems = [];

      for (let i = 0; i < lineItems.length; i += 2) {
        const obj = {};

        lineItems[i].forEach(f => obj[f.name] = f.value);

        if (lineItems[i + 1]) {
          lineItems[i + 1].forEach(f => obj[f.name] = f.value);
        }

        cleanItems.push(obj);
      }
      return {
        success: true,
        data: {
          ...cleanHeader,
          items: cleanItems
        }
      };

    } catch (err) {
      return {
        success: false,
        error: err.response?.data || err.message
      };
    }
  });

});