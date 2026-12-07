from rest_framework.routers import DefaultRouter

from .views import AssetAllocationViewSet, AssetCategoryViewSet, AssetViewSet

router = DefaultRouter()
router.register('asset-categories', AssetCategoryViewSet)
router.register('assets', AssetViewSet)
router.register('allocations', AssetAllocationViewSet)

urlpatterns = router.urls
