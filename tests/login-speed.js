
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const loginPageDuration = new Trend('login_page_duration');
const loginPostDuration = new Trend('login_post_duration');

const BASE_URL = __ENV.K6_BASE_URL || 'https://ecommerce-1-vfo7.onrender.com';
const LOGIN = __ENV.K6_LOGIN;
const PASSWORD = __ENV.K6_PASSWORD;

export const options = {
    vus: 5,
    iterations: 25,

    thresholds: {
        login_page_duration: ['p(95)<2000'],
        login_post_duration: ['p(95)<2000'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {

    const loginPage = http.get(`${BASE_URL}/login`);

    loginPageDuration.add(loginPage.timings.duration);

    check(loginPage, {
        'Login page loaded': (r) => r.status === 200,
    });

    const tokenMatch = (loginPage.body || '').match(
        /name="_csrf"\s+value="([^"]+)"/
    );

    check(tokenMatch, {
        'CSRF token found': (token) => !!token,
    });

    if (!tokenMatch || !LOGIN || !PASSWORD) {
        return;
    }

    const response = http.post(
        `${BASE_URL}/login`,
        {
            identifier: LOGIN,
            password: PASSWORD,
            _csrf: tokenMatch[1],
        },
        {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            redirects: 0,
        }
    );

    loginPostDuration.add(response.timings.duration);

    check(response, {
        'Login successful': (r) =>
            r.status === 302 && r.headers.Location === '/',
    });

    sleep(1);
}
