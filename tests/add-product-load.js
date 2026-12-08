
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';

const BASE_URL = (__ENV.K6_BASE_URL || '').replace(/\/$/, '');
const LOGIN = __ENV.K6_LOGIN;
const PASSWORD = __ENV.K6_PASSWORD;

if (!BASE_URL || !LOGIN || !PASSWORD) {
    throw new Error('Set K6_BASE_URL, K6_LOGIN and K6_PASSWORD first.');
}

const productDuration = new Trend('add_product_duration');
const productFailures = new Counter('add_product_failures');

export const options = {
   stages: [
    { duration: '30s', target: 10 },
    { duration: '30s', target: 25 },
    { duration: '30s', target: 75 },
    { duration: '30s', target: 105 },
    { duration: '30s', target: 500 },
    { duration: '30s', target: 0 }
],

    thresholds: {
        http_req_failed: ['rate<0.10'],
        add_product_failures: ['count<100']
    }
};

// Get the CSRF token from an EJS page.
function getCsrfToken(response) {
    const match = response.body.match(
        /name="_csrf"\s+value="([^"]+)"/i
    );

    return match ? match[1] : null;
}

// Each virtual user logs in once.
// Its session cookie is retained for subsequent requests.
function login() {
    const loginPage = http.get(`${BASE_URL}/login`, {
        redirects: 0
    });

    const loginToken = getCsrfToken(loginPage);

    if (!loginToken) {
        console.error(`VU ${__VU}: Could not get login CSRF token.`);
        return false;
    }

    const loginResponse = http.post(
        `${BASE_URL}/login`,
        {
            identifier: LOGIN,
            password: PASSWORD,
            _csrf: loginToken
        },
        {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            redirects: 0
        }
    );

    const loginSucceeded = check(loginResponse, {
        'login returned redirect': (r) =>
            r.status === 302 || r.status === 303
    });

    if (!loginSucceeded) {
        console.error(
            `VU ${__VU}: Login failed. Status: ${loginResponse.status}`
        );
        return false;
    }

    // Confirm that this session can access the seller page.
    const sellerPage = http.get(`${BASE_URL}/add-product`, {
        redirects: 0
    });

    const sellerAccess = check(sellerPage, {
        'approved seller can access add-product': (r) => r.status === 200
    });

    if (!sellerAccess) {
        console.error(
            `VU ${__VU}: Cannot access add-product. Status: ${sellerPage.status}`
        );
        return false;
    }

    return true;
}

let authenticated = false;

export default function () {
    if (!authenticated) {
        authenticated = login();

        if (!authenticated) {
            sleep(2);
            return;
        }
    }

    // Fetch a fresh CSRF token for each product submission.
    const formPage = http.get(`${BASE_URL}/add-product`, {
        redirects: 0
    });

    const csrfToken = getCsrfToken(formPage);

    if (formPage.status !== 200 || !csrfToken) {
        productFailures.add(1);
        console.error(
            `VU ${__VU}: Could not load product form. Status: ${formPage.status}`
        );
        sleep(1);
        return;
    }

    const uniqueTitle =
        `K6 Test Product VU-${__VU}-ITER-${__ITER}-${Date.now()}`;

    const productData = {
        _csrf: csrfToken,
        title: uniqueTitle,
        price: '15000',
        description: 'Product created during a controlled k6 load test.',
        phoneNumber: '08012345678',
        category: 'Electronics',
        subcategory: 'Mobile Phones',
        condition: 'brand-new',
        isNegotiable: 'false'
    };

    const response = http.post(
        `${BASE_URL}/add-product`,
        productData,
        {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            redirects: 0,
            tags: {
                name: 'POST /add-product'
            }
        }
    );

    productDuration.add(response.timings.duration);

    const success = check(response, {
        'product submission returned redirect': (r) =>
            r.status === 302 || r.status === 303,
        'redirect points to add-product': (r) => {
            const location = r.headers.Location || r.headers.location || '';
            return location.includes('/add-product');
        }
    });

    if (!success) {
        productFailures.add(1);
        console.error(
            `VU ${__VU}: Product submission failed. Status: ${response.status}`
        );
    }

    sleep(1);
}
