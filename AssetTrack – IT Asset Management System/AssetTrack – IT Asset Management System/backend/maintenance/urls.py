from rest_framework.routers import DefaultRouter

from .views import AssetMaintenanceViewSet

router = DefaultRouter()
router.register('maintenance', AssetMaintenanceViewSet, basename='maintenance')

urlpatterns = router.urls
