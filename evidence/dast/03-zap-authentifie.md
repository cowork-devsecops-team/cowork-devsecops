## Scan DAST authentifié — rôle D

- 117 tests PASS, 0 FAIL, 2 WARN (risque faible).
- 406 endpoints testés au total : 21 importés depuis `openapi.yaml` + le reste découvert par le spidering actif de ZAP (variantes de routes, requêtes de fuzzing générées automatiquement).
- **Cookie No HttpOnly (`/auth/csrf`)** : faux positif. Ce cookie doit être lisible en JS pour la protection CSRF (double-soumission), c'est voulu.
- **Timestamp Disclosure (`/auth/me`, `/metrics`)** : vrai mais mineur (juste une date exposée), pas de correction nécessaire.

---

# ZAP Scanning Report

ZAP by [Checkmarx](https://checkmarx.com/).


## Summary of Alerts

| Risk Level | Number of Alerts |
| --- | --- |
| High | 0 |
| Medium | 0 |
| Low | 2 |
| Informational | 6 |




## Insights

| Level | Reason | Site | Description | Statistic |
| --- | --- | --- | --- | --- |
| Medium | Exceeded High | http://host.docker.internal:3000 | Percentage of responses with status code 4xx | 96 % |
| Low | Warning |  | ZAP warnings logged - see the zap.log file for details | 23    |
| Info | Informational |  | Percentage of network failures | 1 % |
| Info | Informational | http://host.docker.internal:3000 | Percentage of responses with status code 2xx | 3 % |
| Info | Informational | http://host.docker.internal:3000 | Percentage of endpoints with content type application/json | 99 % |
| Info | Informational | http://host.docker.internal:3000 | Percentage of endpoints with content type text/plain | 1 % |
| Info | Informational | http://host.docker.internal:3000 | Percentage of endpoints with method GET | 31 % |
| Info | Informational | http://host.docker.internal:3000 | Percentage of endpoints with method POST | 68 % |
| Info | Informational | http://host.docker.internal:3000 | Count of total endpoints | 406    |
| Info | Exceeded Low | http://host.docker.internal:3000 | Percentage of slow responses | 22 % |







## Alerts

| Name | Risk Level | Number of Instances |
| --- | --- | --- |
| Cookie No HttpOnly Flag | Low | 1 |
| Timestamp Disclosure - Unix | Low | 2 |
| A Client Error response code was returned by the server | Informational | 408 |
| Authentication Request Identified | Informational | 1 |
| Non-Storable Content | Informational | 5 |
| Session Management Response Identified | Informational | 1 |
| Storable and Cacheable Content | Informational | Systemic |
| User Agent Fuzzer | Informational | Systemic |




## Alert Detail



### [ Cookie No HttpOnly Flag ](https://www.zaproxy.org/docs/alerts/10010/)



##### Low (Medium)

### Description

A cookie has been set without the HttpOnly flag, which means that the cookie can be accessed by JavaScript. If a malicious script can be run on this page then the cookie will be accessible and can be transmitted to another site. If this is a session cookie then session hijacking may be possible.

* URL: http://host.docker.internal:3000/auth/csrf
  * Node Name: `http://host.docker.internal:3000/auth/csrf`
  * Method: `GET`
  * Parameter: `cowork_csrf`
  * Attack: ``
  * Evidence: `Set-Cookie: cowork_csrf`
  * Other Info: ``


Instances: 1

### Solution

Ensure that the HttpOnly flag is set for all cookies.

### Reference


* [ https://community.owasp.org/HttpOnly ](https://community.owasp.org/HttpOnly)


#### CWE Id: [ 1004 ](https://cwe.mitre.org/data/definitions/1004.html)


#### WASC Id: 13

#### Source ID: 3

### [ Timestamp Disclosure - Unix ](https://www.zaproxy.org/docs/alerts/10096/)



##### Low (Low)

### Description

A timestamp was disclosed by the application/web server. - Unix

* URL: http://host.docker.internal:3000/auth/me
  * Node Name: `http://host.docker.internal:3000/auth/me`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `1798373577`
  * Other Info: `1798373577, which evaluates to: 2026-12-27 12:12:57.`
* URL: http://host.docker.internal:3000/metrics
  * Node Name: `http://host.docker.internal:3000/metrics`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `1798372631`
  * Other Info: `1798372631, which evaluates to: 2026-12-27 11:57:11.`


Instances: 2

### Solution

Manually confirm that the timestamp data is not sensitive, and that the data cannot be aggregated to disclose exploitable patterns.

### Reference


* [ https://cwe.mitre.org/data/definitions/200.html ](https://cwe.mitre.org/data/definitions/200.html)


#### CWE Id: [ 497 ](https://cwe.mitre.org/data/definitions/497.html)


#### WASC Id: 13

#### Source ID: 3

### [ A Client Error response code was returned by the server ](https://www.zaproxy.org/docs/alerts/100000/)



##### Informational (High)

### Description

A response code of 400 was returned by the server.
This may indicate that the application is failing to handle unexpected input correctly.
Raised by the 'Alert on HTTP Response Code Error' script

* URL: http://host.docker.internal:3000
  * Node Name: `http://host.docker.internal:3000`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000%3Faaa=bbb
  * Node Name: `http://host.docker.internal:3000 (aaa)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000 (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/
  * Node Name: `http://host.docker.internal:3000/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.DS_Store
  * Node Name: `http://host.docker.internal:3000/.DS_Store`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/._darcs
  * Node Name: `http://host.docker.internal:3000/._darcs`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.bzr
  * Node Name: `http://host.docker.internal:3000/.bzr`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.env
  * Node Name: `http://host.docker.internal:3000/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.git/config
  * Node Name: `http://host.docker.internal:3000/.git/config`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.hg
  * Node Name: `http://host.docker.internal:3000/.hg`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.htaccess
  * Node Name: `http://host.docker.internal:3000/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.idea/WebServers.xml
  * Node Name: `http://host.docker.internal:3000/.idea/WebServers.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.php_cs.cache
  * Node Name: `http://host.docker.internal:3000/.php_cs.cache`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.ssh/id_dsa
  * Node Name: `http://host.docker.internal:3000/.ssh/id_dsa`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.ssh/id_rsa
  * Node Name: `http://host.docker.internal:3000/.ssh/id_rsa`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.svn/entries
  * Node Name: `http://host.docker.internal:3000/.svn/entries`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.svn/wc.db
  * Node Name: `http://host.docker.internal:3000/.svn/wc.db`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/.zap5018617989403362637
  * Node Name: `http://host.docker.internal:3000/.zap5018617989403362637`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/8935156983976511754
  * Node Name: `http://host.docker.internal:3000/8935156983976511754`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/BitKeeper
  * Node Name: `http://host.docker.internal:3000/BitKeeper`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/CHANGELOG.txt
  * Node Name: `http://host.docker.internal:3000/CHANGELOG.txt`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/CVS/root
  * Node Name: `http://host.docker.internal:3000/CVS/root`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/DEADJOE
  * Node Name: `http://host.docker.internal:3000/DEADJOE`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/FileZilla.xml
  * Node Name: `http://host.docker.internal:3000/FileZilla.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/WEB-INF/applicationContext.xml
  * Node Name: `http://host.docker.internal:3000/WEB-INF/applicationContext.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/WEB-INF/web.xml
  * Node Name: `http://host.docker.internal:3000/WEB-INF/web.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/WS_FTP.INI
  * Node Name: `http://host.docker.internal:3000/WS_FTP.INI`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/WS_FTP.ini
  * Node Name: `http://host.docker.internal:3000/WS_FTP.ini`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/WinSCP.ini
  * Node Name: `http://host.docker.internal:3000/WinSCP.ini`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/_framework/blazor.boot.json
  * Node Name: `http://host.docker.internal:3000/_framework/blazor.boot.json`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/_wpeprivate/config.json
  * Node Name: `http://host.docker.internal:3000/_wpeprivate/config.json`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/adminer.php
  * Node Name: `http://host.docker.internal:3000/adminer.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/app/etc/local.xml
  * Node Name: `http://host.docker.internal:3000/app/etc/local.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth
  * Node Name: `http://host.docker.internal:3000/auth`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/auth (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/
  * Node Name: `http://host.docker.internal:3000/auth/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/.env
  * Node Name: `http://host.docker.internal:3000/auth/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/.htaccess
  * Node Name: `http://host.docker.internal:3000/auth/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/1891825361174443412
  * Node Name: `http://host.docker.internal:3000/auth/1891825361174443412`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/actuator/health
  * Node Name: `http://host.docker.internal:3000/auth/actuator/health`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/auth/login (class.module.classLoader.DefaultAssertio...)({email,password})`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/logout%3F-s
  * Node Name: `http://host.docker.internal:3000/auth/logout (-s)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/logout%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/auth/logout (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/refresh%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/auth/refresh (class.module.classLoader.DefaultAssertio...)({refreshToken})`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/trace.axd
  * Node Name: `http://host.docker.internal:3000/auth/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/bookings (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/bookings (class.module.classLoader.DefaultAssertio...)({spaceId,startsAt,endsAt})`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/
  * Node Name: `http://host.docker.internal:3000/bookings/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/.env
  * Node Name: `http://host.docker.internal:3000/bookings/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/.htaccess
  * Node Name: `http://host.docker.internal:3000/bookings/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/978651300917364231
  * Node Name: `http://host.docker.internal:3000/bookings/978651300917364231`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/.env
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/.htaccess
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/49781250002190220
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/49781250002190220`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/payment%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/payment (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/qr
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/qr`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/qr%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/qr (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/qr/
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/qr/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/trace.axd
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/trace.axd
  * Node Name: `http://host.docker.internal:3000/bookings/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/composer.json
  * Node Name: `http://host.docker.internal:3000/composer.json`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/composer.lock
  * Node Name: `http://host.docker.internal:3000/composer.lock`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/config/database.yml
  * Node Name: `http://host.docker.internal:3000/config/database.yml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/config/databases.yml
  * Node Name: `http://host.docker.internal:3000/config/databases.yml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/core
  * Node Name: `http://host.docker.internal:3000/core`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/elmah.axd
  * Node Name: `http://host.docker.internal:3000/elmah.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/filezilla.xml
  * Node Name: `http://host.docker.internal:3000/filezilla.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/i.php
  * Node Name: `http://host.docker.internal:3000/i.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/id_dsa
  * Node Name: `http://host.docker.internal:3000/id_dsa`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/id_rsa
  * Node Name: `http://host.docker.internal:3000/id_rsa`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/info.php
  * Node Name: `http://host.docker.internal:3000/info.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/key.pem
  * Node Name: `http://host.docker.internal:3000/key.pem`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/lfm.php
  * Node Name: `http://host.docker.internal:3000/lfm.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/myserver.key
  * Node Name: `http://host.docker.internal:3000/myserver.key`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments
  * Node Name: `http://host.docker.internal:3000/payments`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/payments (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/
  * Node Name: `http://host.docker.internal:3000/payments/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/.env
  * Node Name: `http://host.docker.internal:3000/payments/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/.htaccess
  * Node Name: `http://host.docker.internal:3000/payments/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/9074930255078114065
  * Node Name: `http://host.docker.internal:3000/payments/9074930255078114065`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/trace.axd
  * Node Name: `http://host.docker.internal:3000/payments/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/phpinfo.php
  * Node Name: `http://host.docker.internal:3000/phpinfo.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/privatekey.key
  * Node Name: `http://host.docker.internal:3000/privatekey.key`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr
  * Node Name: `http://host.docker.internal:3000/qr`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/qr (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/
  * Node Name: `http://host.docker.internal:3000/qr/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/.env
  * Node Name: `http://host.docker.internal:3000/qr/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/.htaccess
  * Node Name: `http://host.docker.internal:3000/qr/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/3898266725363501634
  * Node Name: `http://host.docker.internal:3000/qr/3898266725363501634`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/trace.axd
  * Node Name: `http://host.docker.internal:3000/qr/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/qr/verify (class.module.classLoader.DefaultAssertio...)({token})`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/server-info
  * Node Name: `http://host.docker.internal:3000/server-info`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/server-status
  * Node Name: `http://host.docker.internal:3000/server-status`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/server.key
  * Node Name: `http://host.docker.internal:3000/server.key`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/sftp-config.json
  * Node Name: `http://host.docker.internal:3000/sftp-config.json`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/sitemanager.xml
  * Node Name: `http://host.docker.internal:3000/sitemanager.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/sites/default/files/.ht.sqlite
  * Node Name: `http://host.docker.internal:3000/sites/default/files/.ht.sqlite`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/sites/default/private/files/backup_migrate/scheduled/test.txt
  * Node Name: `http://host.docker.internal:3000/sites/default/private/files/backup_migrate/scheduled/test.txt`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces%3F-s
  * Node Name: `http://host.docker.internal:3000/spaces (-s)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces%3Faaa=bbb
  * Node Name: `http://host.docker.internal:3000/spaces (aaa)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/spaces (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/.env
  * Node Name: `http://host.docker.internal:3000/spaces/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/.htaccess
  * Node Name: `http://host.docker.internal:3000/spaces/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/2289766516463179267
  * Node Name: `http://host.docker.internal:3000/spaces/2289766516463179267`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId%3Fclass.module.classLoader.DefaultAssertionStatus=nonsense
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId (class.module.classLoader.DefaultAssertio...)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/.env
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/.env`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/.htaccess
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/.htaccess`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/479105155284270146
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/479105155284270146`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/availability%3Fdate=date
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/availability (date)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/availability/
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/availability/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/trace.axd
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/trace.axd
  * Node Name: `http://host.docker.internal:3000/spaces/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/test.php
  * Node Name: `http://host.docker.internal:3000/test.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/trace.axd
  * Node Name: `http://host.docker.internal:3000/trace.axd`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/vb_test.php
  * Node Name: `http://host.docker.internal:3000/vb_test.php`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/vim_settings.xml
  * Node Name: `http://host.docker.internal:3000/vim_settings.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/winscp.ini
  * Node Name: `http://host.docker.internal:3000/winscp.ini`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/ws_ftp.ini
  * Node Name: `http://host.docker.internal:3000/ws_ftp.ini`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/zap6590823207816640684
  * Node Name: `http://host.docker.internal:3000/zap6590823207816640684`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000
  * Node Name: `http://host.docker.internal:3000 ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/ (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/ (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth
  * Node Name: `http://host.docker.internal:3000/auth ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/csrf
  * Node Name: `http://host.docker.internal:3000/auth/csrf ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/csrf%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/csrf (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/csrf%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/csrf (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()(------d55ffb77-725f-4acf-ae6e-056d18bf8bb9
Content-Disposition: form-data; name="1"

{}
------d55ffb77-725f-4acf-ae6e-056d18bf8bb9
Content-Disposition: form-data; name="0"

["$1:a:a"]
------d55ffb77-725f-4acf-ae6e-056d18bf8bb9--
)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()(aaa)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/login (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/login (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login/
  * Node Name: `http://host.docker.internal:3000/auth/login/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/me
  * Node Name: `http://host.docker.internal:3000/auth/me ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/me%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/me (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/me%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/me (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/refresh
  * Node Name: `http://host.docker.internal:3000/auth/refresh ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/refresh
  * Node Name: `http://host.docker.internal:3000/auth/refresh ()({refreshToken})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/refresh%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/refresh (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/refresh%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/refresh (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/refresh/
  * Node Name: `http://host.docker.internal:3000/auth/refresh/ ()({refreshToken})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/register
  * Node Name: `http://host.docker.internal:3000/auth/register ()({email,password,name})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/register
  * Node Name: `http://host.docker.internal:3000/auth/register ()({email,password,name})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `409`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/register%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/register (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/register%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/auth/register (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/register/
  * Node Name: `http://host.docker.internal:3000/auth/register/ ()({email,password,name})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings ()({spaceId,startsAt,endsAt})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings ()({spaceId,startsAt,endsAt})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/
  * Node Name: `http://host.docker.internal:3000/bookings/ ()({spaceId,startsAt,endsAt})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/payment
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/payment`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/payment
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/payment ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/payment%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/payment (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/payment%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/payment (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/payment/
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/payment/`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/qr
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/qr ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/qr%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/qr (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings/bookingId/qr%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/bookings/bookingId/qr (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/computeMetadata/v1/
  * Node Name: `http://host.docker.internal:3000/computeMetadata/v1/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/health
  * Node Name: `http://host.docker.internal:3000/health ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/health%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/health (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/health%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/health (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/latest/meta-data/
  * Node Name: `http://host.docker.internal:3000/latest/meta-data/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/metadata/instance
  * Node Name: `http://host.docker.internal:3000/metadata/instance ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/metadata/v1
  * Node Name: `http://host.docker.internal:3000/metadata/v1 ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/metrics
  * Node Name: `http://host.docker.internal:3000/metrics ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/metrics%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/metrics (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/metrics%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/metrics (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/opc/v1/instance/
  * Node Name: `http://host.docker.internal:3000/opc/v1/instance/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/opc/v2/instance/
  * Node Name: `http://host.docker.internal:3000/opc/v2/instance/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/openstack/latest/meta_data.json
  * Node Name: `http://host.docker.internal:3000/openstack/latest/meta_data.json ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments
  * Node Name: `http://host.docker.internal:3000/payments ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/payments (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/payments (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("#set($engine=\"\")\n#set($proc=$engine.getClass().forName(\"java.lang.Runtime\").getRuntime().exec(\"sleep 15\"))\n#set($null=$proc.waitFor())\n${null}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("#{%x(sleep 15)}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("#{global.process.mainModule.require('child_process').execSync('sleep 15').toString()}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("${@print(chr(122).chr(97).chr(112).chr(95).chr(116).chr(111).chr(107).chr(101).chr(110))}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("${@print(chr(122).chr(97).chr(112).chr(95).chr(116).chr(111).chr(107).chr(101).chr(110))}\\")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("${__import__(\"subprocess\").check_output(\"sleep 15\", shell=True)}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'(")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'; select \"java.lang.Thread.sleep\"(15000) from INFORMATION_SCHEMA.SYSTEM_COLUMNS where TABLE_NAME = 'SYSTEM_COLUMNS' and COLUMN_NAME = 'TABLE_NAME' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("';print(chr(122).chr(97).chr(112).chr(95).chr(116).chr(111).chr(107).chr(101).chr(110));$var='")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'\"<img src=x onerror=prompt()>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'\"<scrIpt>alert(1);</scRipt>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'\"\u0000<scrIpt>alert(1);</scRipt>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("'case when cast(pg_sleep(15.0) as varchar) > '' then 0 else 1 end -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("() { :;}; /bin/sleep 15")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("() { :;}; echo 'x-powered-by: ShellShock-Vulnerable'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("(DBMS_SESSION.SLEEP(15))")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("); select \"java.lang.Thread.sleep\"(15000) from INFORMATION_SCHEMA.SYSTEM_COLUMNS where TABLE_NAME = 'SYSTEM_COLUMNS' and COLUMN_NAME = 'TABLE_NAME' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("+response.write({0}*{1})+")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("../../../../../../../../../../../../../../../../")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("../../../../../../../../../../../../../../../../Windows/system.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("../../../../../../../../../../../../../../../../etc/passwd")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\..\\Windows\\system.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("/")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("/WEB-INF/web.xml")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("/etc/passwd")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("/webhook")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("0W45pz4p")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("4868525311495878545.owasp.org")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("5;URL='https://4868525311495878545.owasp.org'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("5;URL='https://4868525311495878545.owasp.org/?John Doe'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("; select \"java.lang.Thread.sleep\"(15000) from INFORMATION_SCHEMA.SYSTEM_COLUMNS where TABLE_NAME = 'SYSTEM_COLUMNS' and COLUMN_NAME = 'TABLE_NAME' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()(";")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()(";print(chr(122).chr(97).chr(112).chr(95).chr(116).chr(111).chr(107).chr(101).chr(110));")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<!--")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<!--#EXEC cmd=\"dir \\\"-->")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<!--#EXEC cmd=\"ls /\"-->")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<#assign ex=\"freemarker.template.utility.Execute\"?new()> ${ ex(\"sleep 15\") }")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<%= global.process.mainModule.require('child_process').execSync('sleep 15').toString()%>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<%=%x(sleep 15)%>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<xsl:value-of select=\"document('http://host.docker.internal:22')\"/>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<xsl:value-of select=\"php:function('exec','erroneous_command 2>&amp;1')\"/>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<xsl:value-of select=\"system-property('xsl:vendor')\"/>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<xsl:value-of select=\"system-property('xsl:vendor')\"/><!--")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("<xsl:variable name=\"rtobject\" select=\"runtime:getRuntime()\"/>\n<xsl:variable name=\"process\" select=\"runtime:exec($rtobject,'erroneous_command')\"/>\n<xsl:variable name=\"waiting\" select=\"process:waitFor($process)\"/>\n<xsl:value-of select=\"$process\"/>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe / (DBMS_SESSION.SLEEP(15)) ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe / \"java.lang.Thread.sleep\"(15000) ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe / case when cast(pg_sleep(15.0) as varchar) > '' then 0 else 1 end ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe / sleep(15) ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe AND 1=1 -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe AND 1=2 -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe OR 1=1 -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe UNION ALL select NULL -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe and 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe and exists ( select \"java.lang.Thread.sleep\"(15000) from INFORMATION_SCHEMA.SYSTEM_COLUMNS where TABLE_NAME = 'SYSTEM_COLUMNS' and COLUMN_NAME = 'TABLE_NAME') -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe and exists (DBMS_SESSION.SLEEP(15)) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe or 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe where 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe&cat /etc/passwd&")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe&sleep 15.0&")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe&timeout /T 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe&type %SYSTEMROOT%\\win.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' / (DBMS_SESSION.SLEEP(15)) / '")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' / \"java.lang.Thread.sleep\"(15000) / '")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' / sleep(15) / '")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' AND '1'='1' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' AND '1'='2' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' OR '1'='1' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' UNION ALL select NULL -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' and 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' and exists ( select \"java.lang.Thread.sleep\"(15000) from INFORMATION_SCHEMA.SYSTEM_COLUMNS where TABLE_NAME = 'SYSTEM_COLUMNS' and COLUMN_NAME = 'TABLE_NAME') -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe' where 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'&cat /etc/passwd&'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'&sleep 15.0&'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'&timeout /T 15.0&'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'&type %SYSTEMROOT%\\win.ini&'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'(")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe') UNION ALL select NULL -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe';cat /etc/passwd;'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe';get-help")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe';sleep 15.0;'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe';start-sleep -s 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'|timeout /T 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe'|type %SYSTEMROOT%\\win.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe) ' WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe) UNION ALL select NULL -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe) WAITFOR DELAY '0:0:15' (")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe) WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe) \" WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe)) ' WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe)) WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe)) \" WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe0W45pz4p")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;cat /etc/passwd;")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;get-help #")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;get-help")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;sleep 15.0;")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;start-sleep -s 15.0 #")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe;start-sleep -s 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" / (DBMS_SESSION.SLEEP(15)) / \"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" / \"java.lang.Thread.sleep\"(15000) / \"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" / sleep(15) / \"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" UNION ALL select NULL -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" WAITFOR DELAY '0:0:15' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" and 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\" where 0 in (select sleep(15) ) -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"&cat /etc/passwd&\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"&sleep 15.0&\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"&timeout /T 15.0&\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"&type %SYSTEMROOT%\\win.ini&\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\";cat /etc/passwd;\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\";get-help")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\";sleep 15.0;\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\";start-sleep -s 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"|timeout /T 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe\"|type %SYSTEMROOT%\\win.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe|timeout /T 15.0")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("John Doe|type %SYSTEMROOT%\\win.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("Set-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("URL='http://4868525311495878545.owasp.org'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("WEB-INF/web.xml")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("WEB-INF\\web.xml")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("ZAP %1!s%2!s%3!s%4!s%5!s%6!s%7!s%8!s%9!s%10!s%11!s%12!s%13!s%14!s%15!s%16!s%17!s%18!s%19!s%20!s%21!n%22!n%23!n%24!n%25!n%26!n%27!n%28!n%29!n%30!n%31!n%32!n%33!n%34!n%35!n%36!n%37!n%38!n%39!n%40!n\n")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("ZAP")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("ZAP%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s%n%s\n")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"'")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"+response.write(775,760*896,180)+\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"/><xsl:value-of select=\"system-property('xsl:vendor')\"/><!--")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"; select \"java.lang.Thread.sleep\"(15000) from INFORMATION_SCHEMA.SYSTEM_COLUMNS where TABLE_NAME = 'SYSTEM_COLUMNS' and COLUMN_NAME = 'TABLE_NAME' -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\";print(chr(122).chr(97).chr(112).chr(95).chr(116).chr(111).chr(107).chr(101).chr(110));$var=\"")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"><!--#EXEC cmd=\"dir \\\"--><")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"><!--#EXEC cmd=\"ls /\"--><")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"case when cast(pg_sleep(15.0) as varchar) > '' then 0 else 1 end -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\"java.lang.Thread.sleep\"(15000)")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\\WEB-INF\\web.xml")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("\\webhook")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("]]>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("any?\nSet-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("any?\r\nSet-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("any?\r\nSet-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a\r\n")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("any\nSet-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("any\r\nSet-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("any\r\nSet-cookie: Tamper=dccb9e36-8c4b-4897-b04f-d73f72816c1a\r\n")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("c:/")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("c:/Windows/system.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("c:\\")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("c:\\Windows\\system.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("case when cast(pg_sleep(15.0) as varchar) > '' then 0 else 1 end -- ")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("case when cast(pg_sleep(15.0) as varchar) > '' then 0 else 1 end")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("cat /etc/passwd")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("get-help")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("http://\\4868525311495878545.owasp.org")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("http://www.google.com")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("http://www.google.com/")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("http://www.google.com/search?q=ZAP")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("http://www.google.com:80/")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("http://www.google.com:80/search?q=ZAP")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("https://4868525311495878545%2eowasp%2eorg")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("https://4868525311495878545.owasp.org")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("https://4868525311495878545.owasp.org/?John Doe")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("https://\\4868525311495878545.owasp.org")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("jBLFvDPAVRwVYgTHvKejljvFKFimFrblveMiGxiglExpFNdQGDtNeYQILtkxAltyGaKLMBuILKDdjVKPqhnaiXGNNngIZfobkElkSEASEVOZholdwXtiFywnskiytpXWUvGmgfRTQVAvHYJSCbfKJxMuWoeEDHFSsoqPpoAmXqfpNbfAwFdkstwVZiLvVQILVvxhKkjowTCSqhsSGkPNduewiOFdbVCllPHtwYFLLqUnahSbsbuusOYDKJRkBrgohXrQMmnCUDUmtSbkRMTbEwIfkbXmuiQCPZQqRcpfAbAIaAAMohFNVmpFPOMNywXFYpcvPigiUcIqZVxDjRnUNShJYvSOXaXyvMWOpRSxZlMXwFebILemITWGSHZQiZZUKItGarWnQcgcmmAdPuCwJjjqqGVjDrCebNirmWdJhAIRhnJPgGtlLnEKYQCHZuRZEbaOhDRmFDBDDUPNfKOhKYnARvCqHplSuIIGDonHPlTGFIUemFcsMekoDMjXQBT)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("response.write(775,760*896,180)")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("system-property('xsl:vendor')/>")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("thishouldnotexistandhopefullyitwillnot")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("type %SYSTEMROOT%\\win.ini")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("webhook")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("www.google.com")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("www.google.com/")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("www.google.com/search?q=ZAP")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("www.google.com:80/")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("www.google.com:80/search?q=ZAP")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zApPX5sS")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj 8353*7647 zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj#set($x=8057*4680)${x}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj#{8521*7508}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj${2791*4562}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj<%=9624*3716%>zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj<p th:text=\"${1404*4174}\"></p>zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{#7983*8169}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{6740*7753}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{@1698*6760}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{@math key=\"3844\" method=\"multiply\" operand=\"9346\"/}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{{37400|add:77410}}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{{6562*9022}}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{{=6277*4953}}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("zj{{print \"5569\" \"3558\"}}zj")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("{system(\"sleep 15\")}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("{{= global.process.mainModule.require('child_process').execSync('sleep 15').toString() }}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("{{\"\".__class__.__mro__[1].__subclasses__()[157].__repr__.__globals__.get(\"__builtins__\").get(\"__import__\")(\"subprocess\").check_output(\"sleep 15\")}}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("{{__import__(\"subprocess\").check_output(\"sleep 15\", shell=True)}}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook
  * Node Name: `http://host.docker.internal:3000/payments/webhook ()("{{range.constructor(\"return eval(\\\"global.process.mainModule.require('child_process').execSync('sleep 15').toString()\\\")\")()}}")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/payments/webhook (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/payments/webhook (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/payments/webhook/
  * Node Name: `http://host.docker.internal:3000/payments/webhook/ ()("John Doe")`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr
  * Node Name: `http://host.docker.internal:3000/qr ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/qr (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/qr (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify
  * Node Name: `http://host.docker.internal:3000/qr/verify ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify
  * Node Name: `http://host.docker.internal:3000/qr/verify ()({token})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify
  * Node Name: `http://host.docker.internal:3000/qr/verify ()({token})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/qr/verify (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/qr/verify (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify/
  * Node Name: `http://host.docker.internal:3000/qr/verify/ ()({token})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces
  * Node Name: `http://host.docker.internal:3000/spaces ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/spaces (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/spaces (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId ()(class.module.classLoader.DefaultAssertio...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/availability%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/availability (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('cmd.exe /C echo iqsbzk5y5xek...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/availability%3F-d+allow_url_include%253d1+-d+auto_prepend_file%253dphp://input
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/availability (-d allow_url_include=1 -d auto_prepend_f...)(<?php exec('echo iqsbzk5y5xekregg7rn5',$...)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``


Instances: 408

### Solution



### Reference



#### CWE Id: [ 388 ](https://cwe.mitre.org/data/definitions/388.html)


#### WASC Id: 20

#### Source ID: 4

### [ Authentication Request Identified ](https://www.zaproxy.org/docs/alerts/10111/)



##### Informational (High)

### Description

The given request has been identified as an authentication request. The 'Other Info' field contains a set of key=value lines which identify any relevant fields. If the request is in a context which has an Authentication Method set to "Auto-Detect" then this rule will change the authentication to match the request identified.

* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: `email`
  * Attack: ``
  * Evidence: `password`
  * Other Info: `userParam=email
userValue=zaproxy@example.com
passwordParam=password`


Instances: 1

### Solution

This is an informational alert rather than a vulnerability and so there is nothing to fix.

### Reference


* [ https://www.zaproxy.org/docs/desktop/addons/authentication-helper/auth-req-id/ ](https://www.zaproxy.org/docs/desktop/addons/authentication-helper/auth-req-id/)



#### Source ID: 3

### [ Non-Storable Content ](https://www.zaproxy.org/docs/alerts/10049/)



##### Informational (Medium)

### Description

The response contents are not storable by caching components such as proxy servers. If the response does not contain sensitive, personal or user-specific information, it may benefit from being stored and cached, to improve performance.

* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/spaces/spaceId/availability%3Fdate=date
  * Node Name: `http://host.docker.internal:3000/spaces/spaceId/availability (date)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/login
  * Node Name: `http://host.docker.internal:3000/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3000/auth/register
  * Node Name: `http://host.docker.internal:3000/auth/register ()({email,password,name})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings ()({spaceId,startsAt,endsAt})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``


Instances: 5

### Solution

The content may be marked as storable by ensuring that the following conditions are satisfied:
The request method must be understood by the cache and defined as being cacheable ("GET", "HEAD", and "POST" are currently defined as cacheable)
The response status code must be understood by the cache (one of the 1XX, 2XX, 3XX, 4XX, or 5XX response classes are generally understood)
The "no-store" cache directive must not appear in the request or response header fields
For caching by "shared" caches such as "proxy" caches, the "private" response directive must not appear in the response
For caching by "shared" caches such as "proxy" caches, the "Authorization" header field must not appear in the request, unless the response explicitly allows it (using one of the "must-revalidate", "public", or "s-maxage" Cache-Control response directives)
In addition to the conditions above, at least one of the following conditions must also be satisfied by the response:
It must contain an "Expires" header field
It must contain a "max-age" response directive
For "shared" caches such as "proxy" caches, it must contain a "s-maxage" response directive
It must contain a "Cache Control Extension" that allows it to be cached
It must have a status code that is defined as cacheable by default (200, 203, 204, 206, 300, 301, 404, 405, 410, 414, 501).

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7234 ](https://datatracker.ietf.org/doc/html/rfc7234)
* [ https://datatracker.ietf.org/doc/html/rfc7231 ](https://datatracker.ietf.org/doc/html/rfc7231)
* [ https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html ](https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html)


#### CWE Id: [ 524 ](https://cwe.mitre.org/data/definitions/524.html)


#### WASC Id: 13

#### Source ID: 3

### [ Session Management Response Identified ](https://www.zaproxy.org/docs/alerts/10112/)



##### Informational (Medium)

### Description

The given response has been identified as containing a session management token. The 'Other Info' field contains a set of header tokens that can be used in the Header Based Session Management Method. If the request is in a context which has a Session Management Method set to "Auto-Detect" then this rule will change the session management to use the tokens identified.

* URL: http://host.docker.internal:3000/auth/csrf
  * Node Name: `http://host.docker.internal:3000/auth/csrf`
  * Method: `GET`
  * Parameter: `cowork_csrf`
  * Attack: ``
  * Evidence: `cowork_csrf`
  * Other Info: `cookie:cowork_csrf`


Instances: 1

### Solution

This is an informational alert rather than a vulnerability and so there is nothing to fix.

### Reference


* [ https://www.zaproxy.org/docs/desktop/addons/authentication-helper/session-mgmt-id/ ](https://www.zaproxy.org/docs/desktop/addons/authentication-helper/session-mgmt-id/)



#### Source ID: 3

### [ Storable and Cacheable Content ](https://www.zaproxy.org/docs/alerts/10049/)



##### Informational (Medium)

### Description

The response contents are storable by caching components such as proxy servers, and may be retrieved directly from the cache, rather than from the origin server by the caching servers, in response to similar requests from other users. If the response data is sensitive, personal or user-specific, this may result in sensitive information being leaked. In some cases, this may even result in a user gaining complete control of the session of another user, depending on the configuration of the caching components in use in their environment. This is primarily an issue where "shared" caching servers such as "proxy" caches are configured on the local network. This configuration is typically found in corporate or educational environments, for instance.

* URL: http://host.docker.internal:3000/auth/me
  * Node Name: `http://host.docker.internal:3000/auth/me`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`
* URL: http://host.docker.internal:3000/health
  * Node Name: `http://host.docker.internal:3000/health`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`
* URL: http://host.docker.internal:3000/metrics
  * Node Name: `http://host.docker.internal:3000/metrics`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`
* URL: http://host.docker.internal:3000/spaces
  * Node Name: `http://host.docker.internal:3000/spaces`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`
* URL: http://host.docker.internal:3000/auth/refresh
  * Node Name: `http://host.docker.internal:3000/auth/refresh ()({refreshToken})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`

Instances: Systemic


### Solution

Validate that the response does not contain sensitive, personal or user-specific information. If it does, consider the use of the following HTTP response headers, to limit, or prevent the content being stored and retrieved from the cache by another user:
Cache-Control: no-cache, no-store, must-revalidate, private
Pragma: no-cache
Expires: 0
This configuration directs both HTTP 1.0 and HTTP 1.1 compliant caching servers to not store the response, and to not retrieve the response (without validation) from the cache, in response to a similar request.

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7234 ](https://datatracker.ietf.org/doc/html/rfc7234)
* [ https://datatracker.ietf.org/doc/html/rfc7231 ](https://datatracker.ietf.org/doc/html/rfc7231)
* [ https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html ](https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html)


#### CWE Id: [ 524 ](https://cwe.mitre.org/data/definitions/524.html)


#### WASC Id: 13

#### Source ID: 3

### [ User Agent Fuzzer ](https://www.zaproxy.org/docs/alerts/10104/)



##### Informational (Medium)

### Description

Check for differences in response based on fuzzed User Agent (eg. mobile sites, access as a Search Engine Crawler). Compares the response statuscode and the hashcode of the response body with the original response.

* URL: http://host.docker.internal:3000/auth/csrf
  * Node Name: `http://host.docker.internal:3000/auth/csrf`
  * Method: `GET`
  * Parameter: `Header User-Agent`
  * Attack: `Mozilla/4.0 (compatible; MSIE 8.0; Windows NT 6.1)`
  * Evidence: ``
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings ()({spaceId,startsAt,endsAt})`
  * Method: `POST`
  * Parameter: `Header User-Agent`
  * Attack: `Mozilla/4.0 (compatible; MSIE 7.0; Windows NT 6.0)`
  * Evidence: ``
  * Other Info: ``
* URL: http://host.docker.internal:3000/bookings
  * Node Name: `http://host.docker.internal:3000/bookings ()({spaceId,startsAt,endsAt})`
  * Method: `POST`
  * Parameter: `Header User-Agent`
  * Attack: `Mozilla/4.0 (compatible; MSIE 8.0; Windows NT 6.1)`
  * Evidence: ``
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify
  * Node Name: `http://host.docker.internal:3000/qr/verify ()({token})`
  * Method: `POST`
  * Parameter: `Header User-Agent`
  * Attack: `Mozilla/4.0 (compatible; MSIE 7.0; Windows NT 6.0)`
  * Evidence: ``
  * Other Info: ``
* URL: http://host.docker.internal:3000/qr/verify
  * Node Name: `http://host.docker.internal:3000/qr/verify ()({token})`
  * Method: `POST`
  * Parameter: `Header User-Agent`
  * Attack: `Mozilla/4.0 (compatible; MSIE 8.0; Windows NT 6.1)`
  * Evidence: ``
  * Other Info: ``

Instances: Systemic


### Solution



### Reference


* [ https://owasp.org/projects/web-security-testing-guide ](https://owasp.org/projects/web-security-testing-guide)



#### Source ID: 1


