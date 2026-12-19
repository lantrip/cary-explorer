FROM node:24-alpine@sha256:8a32c8cf649a49915a66e81e7a609223c708d0adabf288ee3f4077d765542f85 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig*.json vite.config.ts ./
COPY src ./src
COPY public ./public
# Public settings, not secrets. Empty keeps sign-in off.
ARG VITE_API_URL=
ARG VITE_SIGN_OUT_PATH=
ARG VITE_SUBMIT_NEEDS_SIGN_IN=
ENV VITE_API_URL=$VITE_API_URL VITE_SIGN_OUT_PATH=$VITE_SIGN_OUT_PATH VITE_SUBMIT_NEEDS_SIGN_IN=$VITE_SUBMIT_NEEDS_SIGN_IN
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
