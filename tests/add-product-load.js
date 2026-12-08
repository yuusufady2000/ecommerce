
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';

const BASE_URL = (__ENV.K6_BASE_URL || '').replace(/\/$/, '');

const USERS = [
    {
        email: __ENV.K6_USER1,
        password: __ENV.K6_PASSWORD1
    },
    {
        email: __ENV.K6_USER2,
        password: __ENV.K6_PASSWORD2
    }
];

if (!BASE_URL || USERS.some(user => !user.email || !user.password)) {
    throw new Error(
        'Set K6_BASE_URL, K6_USER1, K6_PASSWORD1, K6_USER2 and K6_PASSWORD2.'
    );
}

const productDuration = new Trend('add_product_duration');
const productFailures = new Counter('add_product_failures');

export const options = {
    stages: [
        { duration: '30s', target: 1000 },
        { duration: '30s', target: 2000 },
        { duration: '30s', target: 3000 },
        { duration: '30s', target: 4500 },
        { duration: '30s', target: 5000 },
        { duration: '30s', target: 6000 },
        { duration: '30s', target: 0 }
    ],

    thresholds: {
        http_req_failed: ['rate<0.10'],
        add_product_failures: ['count<10'],
        add_product_duration: ['p(95)<5000']
    }
};

function getCsrfToken(response) {
    if (!response || typeof response.body !== 'string') {
        return null;
    }

    const match = response.body.match(
        /name="_csrf"\s+value="([^"]+)"/i
    );

    return match ? match[1] : null;
}

function login(user) {
    const loginPage = http.get(`${BASE_URL}/login`, {
        redirects: 0
    });

    const loginToken = getCsrfToken(loginPage);

    if (loginPage.status !== 200 || !loginToken) {
        console.error(`User ${__VU}: Could not load login form.`);
        return false;
    }

    const loginResponse = http.post(
        `${BASE_URL}/login`,
        {
            identifier: user.email,
            password: user.password,
            _csrf: loginToken
        },
        {
            redirects: 0
        }
    );

    const loginRedirect = check(loginResponse, {
        'login returned redirect': r =>
            r.status === 302 || r.status === 303
    });

    if (!loginRedirect) {
        console.error(
            `User ${__VU}: Login failed. Status: ${loginResponse.status}`
        );
        return false;
    }

    const sellerPage = http.get(`${BASE_URL}/add-product`, {
        redirects: 0
    });

    const sellerAccess = check(sellerPage, {
        'approved seller can access product form': r =>
            r.status === 200
    });

    if (!sellerAccess) {
        console.error(
            `User ${__VU}: Seller access failed. Status: ${sellerPage.status}, Location: ${sellerPage.headers.Location || 'none'}`
        );
        return false;
    }

    return true;
}

// Both VUs receive the same release time.
export function setup() {
    return {
        releaseAt: Date.now() + 90000
    };
}

export default function (data) {
    const user = USERS[__VU - 1];

    console.log(`User ${__VU} starting login: ${user.email}`);

    if (!login(user)) {
        productFailures.add(1);
        return;
    }

    // Load the product form and obtain its CSRF token.
    const formPage = http.get(`${BASE_URL}/add-product`, {
        redirects: 0
    });

    const csrfToken = getCsrfToken(formPage);

    if (formPage.status !== 200 || !csrfToken) {
        productFailures.add(1);
        console.error(`User ${__VU}: Could not prepare product form.`);
        return;
    }

    console.log(`User ${__VU} is ready to create a product.`);

    // Wait until both users reach the shared release time.
    const waitTime = Math.max(
        0,
        (data.releaseAt - Date.now()) / 1000
    );

    sleep(waitTime);

    const uniqueTitle =
        `K6 TWO USER TEST VU-${__VU}-${Date.now()}`;

    const productData = {
        _csrf: csrfToken,
        title: uniqueTitle,
        price: '15000',
        description: 'Product created during a two-user concurrency test.',
        phoneNumber: '08012345678',
        category: 'Electronics',
        subcategory: 'Mobile Phones',
        condition: 'brand-new',
        isNegotiable: 'false'
    };

    console.log(`User ${__VU} submitting: ${uniqueTitle}`);

    const response = http.post(
        `${BASE_URL}/add-product`,
        productData,
        {
            redirects: 0,
            tags: {
                name: 'POST /add-product'
            }
        }
    );

    productDuration.add(response.timings.duration);

    const success = check(response, {
        'product submission returned redirect': r =>
            r.status === 302 || r.status === 303,
        'redirect points to add-product': r => {
            const location =
                r.headers.Location || r.headers.location || '';

            return location.includes('/add-product');
        }
    });

    if (!success) {
        productFailures.add(1);

        console.error(
            `User ${__VU}: Product submission failed. Status: ${response.status}`
        );
    } else {
        console.log(
            `User ${__VU}: Submission returned redirect. Product: ${uniqueTitle}`
        );
    }
}
