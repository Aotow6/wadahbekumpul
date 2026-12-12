FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY api_ds ./api_ds
COPY wadah ./wadah
COPY model ./model
COPY dashboard ./dashboard
COPY data ./data
EXPOSE 8001
CMD ["sh", "-c", "uvicorn api_ds.main:app --host 0.0.0.0 --port ${PORT:-8001}"]
